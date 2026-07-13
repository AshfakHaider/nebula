create table public.project_api_keys (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  key_prefix text not null,
  key_hash bytea not null unique,
  created_by uuid not null references auth.users(id) on delete restrict,
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.data_sources rename column config to public_config;

create unique index data_sources_one_csv_per_project
  on public.data_sources(project_id)
  where provider = 'csv';

create table public.sync_runs (
  id uuid primary key default gen_random_uuid(),
  data_source_id uuid not null references public.data_sources(id) on delete cascade,
  status text not null default 'queued' check (status in ('queued', 'running', 'completed', 'failed')),
  records_processed integer not null default 0 check (records_processed >= 0),
  started_at timestamptz,
  finished_at timestamptz,
  error_message text,
  created_at timestamptz not null default now()
);

alter table public.project_api_keys enable row level security;
alter table public.sync_runs enable row level security;

create policy "api_keys_read_analyst" on public.project_api_keys
for select to authenticated
using (
  public.has_workspace_role(
    public.project_workspace(project_id),
    array['admin','analyst']::public.workspace_role[]
  )
);

create policy "api_keys_revoke_admin" on public.project_api_keys
for update to authenticated
using (
  public.has_workspace_role(
    public.project_workspace(project_id),
    array['admin']::public.workspace_role[]
  )
)
with check (
  public.has_workspace_role(
    public.project_workspace(project_id),
    array['admin']::public.workspace_role[]
  )
);

create policy "sync_runs_read_member" on public.sync_runs
for select to authenticated
using (
  exists (
    select 1
    from public.data_sources source
    where source.id = sync_runs.data_source_id
      and public.is_workspace_member(public.project_workspace(source.project_id))
  )
);

alter table public.events
  drop constraint if exists events_project_id_external_id_key;

create unique index if not exists events_project_external_id_unique
  on public.events(project_id, external_id)
  where external_id is not null;

create or replace function public.create_project_api_key(
  target_project uuid,
  key_name text default 'Default'
)
returns table (
  id uuid,
  api_key text,
  key_prefix text,
  name text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  raw_key text := 'neb_live_' || encode(extensions.gen_random_bytes(24), 'hex');
begin
  if not public.has_workspace_role(
    public.project_workspace(target_project),
    array['admin','analyst']::public.workspace_role[]
  ) then
    raise exception 'Insufficient permissions';
  end if;

  if char_length(key_name) < 1 or char_length(key_name) > 80 then
    raise exception 'API key name must be between 1 and 80 characters';
  end if;

  return query
  insert into public.project_api_keys (
    project_id,
    name,
    key_prefix,
    key_hash,
    created_by
  )
  values (
    target_project,
    key_name,
    left(raw_key, 17),
    extensions.digest(raw_key, 'sha256'),
    (select auth.uid())
  )
  returning
    project_api_keys.id,
    raw_key,
    project_api_keys.key_prefix,
    project_api_keys.name,
    project_api_keys.created_at;
end;
$$;

create or replace function public.revoke_project_api_key(target_key uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_project uuid;
begin
  select project_id into target_project
  from public.project_api_keys
  where id = target_key;

  if target_project is null or not public.has_workspace_role(
    public.project_workspace(target_project),
    array['admin']::public.workspace_role[]
  ) then
    raise exception 'API key not found or insufficient permissions';
  end if;

  update public.project_api_keys
  set revoked_at = now()
  where id = target_key;
end;
$$;

create or replace function public.ingest_event_batch(
  raw_api_key text,
  event_batch jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_project uuid;
  target_workspace uuid;
  workspace_limit integer;
  used_this_month bigint;
  requested_count integer;
  inserted_count integer;
begin
  if jsonb_typeof(event_batch) <> 'array' then
    raise exception 'events must be an array';
  end if;

  requested_count := jsonb_array_length(event_batch);
  if requested_count < 1 or requested_count > 100 then
    raise exception 'batch size must be between 1 and 100';
  end if;

  select project_id into target_project
  from public.project_api_keys
  where key_hash = extensions.digest(raw_api_key, 'sha256')
    and revoked_at is null;

  if target_project is null then
    raise exception 'invalid API key';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(target_project::text, 0)
  );

  select p.workspace_id, w.event_limit
  into target_workspace, workspace_limit
  from public.projects p
  join public.workspaces w on w.id = p.workspace_id
  where p.id = target_project;

  select count(*) into used_this_month
  from public.events e
  join public.projects p on p.id = e.project_id
  where p.workspace_id = target_workspace
    and e.received_at >= date_trunc('month', now());

  if used_this_month + requested_count > workspace_limit then
    raise exception 'monthly event limit exceeded';
  end if;

  with incoming as (
    select *
    from jsonb_to_recordset(event_batch) as event_row(
      external_id text,
      event_name text,
      user_key text,
      properties jsonb,
      occurred_at timestamptz
    )
  ),
  inserted as (
    insert into public.events (
      project_id,
      external_id,
      event_name,
      user_key,
      properties,
      occurred_at
    )
    select
      target_project,
      nullif(left(external_id, 200), ''),
      left(event_name, 120),
      nullif(left(user_key, 200), ''),
      coalesce(properties, '{}'::jsonb),
      coalesce(occurred_at, now())
    from incoming
    where event_name is not null and char_length(event_name) between 1 and 120
    on conflict (project_id, external_id) where external_id is not null do nothing
    returning 1
  )
  select count(*) into inserted_count from inserted;

  update public.project_api_keys
  set last_used_at = now()
  where key_hash = extensions.digest(raw_api_key, 'sha256');

  return jsonb_build_object(
    'accepted', inserted_count,
    'duplicates', requested_count - inserted_count,
    'remaining', greatest(workspace_limit - used_this_month - inserted_count, 0)
  );
end;
$$;

create or replace function public.get_dashboard_metrics(
  target_project uuid,
  range_start timestamptz default now() - interval '30 days',
  range_end timestamptz default now()
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  result jsonb;
begin
  if not public.is_workspace_member(public.project_workspace(target_project)) then
    raise exception 'Project not found';
  end if;

  with filtered as (
    select *
    from public.events
    where project_id = target_project
      and occurred_at >= range_start
      and occurred_at < range_end
  ),
  totals as (
    select
      count(*)::bigint as events,
      count(distinct user_key)::bigint as users,
      count(*) filter (where event_name = 'purchase')::bigint as purchases,
      coalesce(sum(
        case when event_name = 'purchase'
          then nullif(properties ->> 'revenue', '')::numeric
          else 0 end
      ), 0) as revenue
    from filtered
  ),
  series as (
    select coalesce(jsonb_agg(jsonb_build_object(
      'date', day,
      'events', events,
      'users', users,
      'revenue', revenue
    ) order by day), '[]'::jsonb) as value
    from (
      select
        date_trunc('day', occurred_at)::date as day,
        count(*)::bigint as events,
        count(distinct user_key)::bigint as users,
        coalesce(sum(
          case when event_name = 'purchase'
            then nullif(properties ->> 'revenue', '')::numeric
            else 0 end
        ), 0) as revenue
      from filtered
      group by 1
    ) daily
  ),
  funnel as (
    select coalesce(jsonb_agg(jsonb_build_object(
      'stage', stage,
      'count', count
    ) order by position), '[]'::jsonb) as value
    from (
      select funnel_stage.stage, funnel_stage.position, count(filtered.id)::bigint
      from (values
        ('page_view', 1),
        ('signup', 2),
        ('activated', 3),
        ('purchase', 4),
        ('retained', 5)
      ) as funnel_stage(stage, position)
      left join filtered on filtered.event_name = funnel_stage.stage
      group by funnel_stage.stage, funnel_stage.position
    ) stages
  ),
  channels as (
    select coalesce(jsonb_agg(jsonb_build_object(
      'name', channel,
      'value', count
    ) order by count desc), '[]'::jsonb) as value
    from (
      select coalesce(nullif(properties ->> 'channel', ''), 'Direct') as channel,
        count(*)::bigint
      from filtered
      group by 1
      order by 2 desc
      limit 8
    ) channel_counts
  )
  select jsonb_build_object(
    'totals', to_jsonb(totals),
    'series', series.value,
    'funnel', funnel.value,
    'channels', channels.value
  )
  into result
  from totals, series, funnel, channels;

  return result;
end;
$$;

create or replace function public.import_event_batch(
  target_project uuid,
  event_batch jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_workspace uuid := public.project_workspace(target_project);
  workspace_limit integer;
  used_this_month bigint;
  requested_count integer;
  inserted_count integer;
begin
  if not public.has_workspace_role(
    target_workspace,
    array['admin','analyst']::public.workspace_role[]
  ) then
    raise exception 'Insufficient permissions';
  end if;

  if jsonb_typeof(event_batch) <> 'array' then
    raise exception 'events must be an array';
  end if;

  requested_count := jsonb_array_length(event_batch);
  if requested_count < 1 or requested_count > 1000 then
    raise exception 'import batch size must be between 1 and 1000';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(target_project::text, 0)
  );

  select event_limit into workspace_limit
  from public.workspaces where id = target_workspace;

  select count(*) into used_this_month
  from public.events e
  join public.projects p on p.id = e.project_id
  where p.workspace_id = target_workspace
    and e.received_at >= date_trunc('month', now());

  if used_this_month + requested_count > workspace_limit then
    raise exception 'monthly event limit exceeded';
  end if;

  with incoming as (
    select *
    from jsonb_to_recordset(event_batch) as event_row(
      external_id text,
      event_name text,
      user_key text,
      properties jsonb,
      occurred_at timestamptz
    )
  ),
  inserted as (
    insert into public.events (
      project_id,
      external_id,
      event_name,
      user_key,
      properties,
      occurred_at
    )
    select
      target_project,
      nullif(left(external_id, 200), ''),
      left(event_name, 120),
      nullif(left(user_key, 200), ''),
      coalesce(properties, '{}'::jsonb),
      coalesce(occurred_at, now())
    from incoming
    where event_name is not null and char_length(event_name) between 1 and 120
    on conflict (project_id, external_id) where external_id is not null do nothing
    returning 1
  )
  select count(*) into inserted_count from inserted;

  insert into public.data_sources (
    project_id,
    provider,
    name,
    status,
    public_config,
    last_synced_at,
    created_by
  )
  values (
    target_project,
    'csv',
    'CSV Import',
    'connected',
    jsonb_build_object('last_import_count', inserted_count),
    now(),
    (select auth.uid())
  )
  on conflict (project_id) where provider = 'csv'
  do update set
    status = 'connected',
    public_config = excluded.public_config,
    last_synced_at = excluded.last_synced_at,
    updated_at = now();

  return jsonb_build_object(
    'accepted', inserted_count,
    'duplicates', requested_count - inserted_count,
    'remaining', greatest(workspace_limit - used_this_month - inserted_count, 0)
  );
end;
$$;

revoke all on function public.ingest_event_batch(text, jsonb) from public, anon, authenticated;
grant execute on function public.ingest_event_batch(text, jsonb) to service_role;

revoke all on function public.create_project_api_key(uuid, text) from public, anon;
grant execute on function public.create_project_api_key(uuid, text) to authenticated;

revoke all on function public.revoke_project_api_key(uuid) from public, anon;
grant execute on function public.revoke_project_api_key(uuid) to authenticated;

revoke all on function public.get_dashboard_metrics(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.get_dashboard_metrics(uuid, timestamptz, timestamptz) to authenticated;

revoke all on function public.import_event_batch(uuid, jsonb) from public, anon;
grant execute on function public.import_event_batch(uuid, jsonb) to authenticated;
