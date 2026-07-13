alter table public.subscriptions
  add column if not exists stripe_price_id text,
  add column if not exists billing_interval text check (billing_interval in ('month', 'year')),
  add column if not exists created_at timestamptz not null default now();

create table public.plan_entitlements (
  plan public.subscription_plan primary key,
  event_limit integer not null,
  ai_request_limit integer not null,
  project_limit integer,
  member_limit integer,
  data_source_limit integer,
  sql_lab_enabled boolean not null,
  anomaly_detection_enabled boolean not null,
  auto_optimization_enabled boolean not null,
  custom_retention_days integer
);

insert into public.plan_entitlements (
  plan, event_limit, ai_request_limit, project_limit, member_limit,
  data_source_limit, sql_lab_enabled, anomaly_detection_enabled,
  auto_optimization_enabled, custom_retention_days
)
values
  ('free', 1000, 20, 1, 1, 1, false, false, false, 30),
  ('starter', 10000, 200, 3, 3, 2, false, true, false, 90),
  ('growth', 100000, 2000, 20, 15, 10, true, true, true, 365),
  ('enterprise', 10000000, 10000, null, null, null, true, true, true, null)
on conflict (plan) do update set
  event_limit = excluded.event_limit,
  ai_request_limit = excluded.ai_request_limit,
  project_limit = excluded.project_limit,
  member_limit = excluded.member_limit,
  data_source_limit = excluded.data_source_limit,
  sql_lab_enabled = excluded.sql_lab_enabled,
  anomaly_detection_enabled = excluded.anomaly_detection_enabled,
  auto_optimization_enabled = excluded.auto_optimization_enabled,
  custom_retention_days = excluded.custom_retention_days;

create table public.billing_webhook_events (
  stripe_event_id text primary key,
  event_type text not null,
  workspace_id uuid references public.workspaces(id) on delete set null,
  processed_at timestamptz not null default now()
);

create table public.usage_reports (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  usage_date date not null,
  event_count integer not null default 0,
  ai_request_count integer not null default 0,
  stripe_meter_identifier text unique,
  reported_at timestamptz,
  created_at timestamptz not null default now(),
  unique (workspace_id, usage_date)
);

alter table public.plan_entitlements enable row level security;
alter table public.billing_webhook_events enable row level security;
alter table public.usage_reports enable row level security;

create policy "entitlements_read_authenticated" on public.plan_entitlements
for select to authenticated using (true);

create policy "usage_reports_read_admin" on public.usage_reports
for select to authenticated
using (
  public.has_workspace_role(
    workspace_id,
    array['admin']::public.workspace_role[]
  )
);

create or replace function public.enforce_workspace_resource_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_workspace uuid;
  resource_limit integer;
  current_count integer;
begin
  if tg_table_name in ('workspace_members', 'projects') then
    target_workspace := (to_jsonb(new) ->> 'workspace_id')::uuid;
  else
    target_workspace := public.project_workspace(
      (to_jsonb(new) ->> 'project_id')::uuid
    );
  end if;

  if tg_table_name = 'workspace_members' then
    select entitlement.member_limit into resource_limit
    from public.workspaces workspace
    join public.plan_entitlements entitlement on entitlement.plan = workspace.plan
    where workspace.id = target_workspace;
    select count(*) into current_count
    from public.workspace_members where workspace_id = target_workspace;
  elsif tg_table_name = 'projects' then
    select entitlement.project_limit into resource_limit
    from public.workspaces workspace
    join public.plan_entitlements entitlement on entitlement.plan = workspace.plan
    where workspace.id = target_workspace;
    select count(*) into current_count
    from public.projects where workspace_id = target_workspace;
  else
    select entitlement.data_source_limit into resource_limit
    from public.workspaces workspace
    join public.plan_entitlements entitlement on entitlement.plan = workspace.plan
    where workspace.id = target_workspace;
    select count(*) into current_count
    from public.data_sources source
    join public.projects project on project.id = source.project_id
    where project.workspace_id = target_workspace;
  end if;

  if resource_limit is not null and current_count >= resource_limit then
    raise exception '% limit reached for the current plan', tg_table_name;
  end if;
  return new;
end;
$$;

create trigger enforce_member_plan_limit
before insert on public.workspace_members
for each row execute function public.enforce_workspace_resource_limit();

create trigger enforce_project_plan_limit
before insert on public.projects
for each row execute function public.enforce_workspace_resource_limit();

create trigger enforce_data_source_plan_limit
before insert on public.data_sources
for each row execute function public.enforce_workspace_resource_limit();

create or replace function public.has_plan_feature(
  target_workspace uuid,
  feature_name text
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case feature_name
    when 'sql_lab' then entitlement.sql_lab_enabled
    when 'anomaly_detection' then entitlement.anomaly_detection_enabled
    when 'auto_optimization' then entitlement.auto_optimization_enabled
    else false
  end
  from public.workspaces workspace
  join public.plan_entitlements entitlement on entitlement.plan = workspace.plan
  where workspace.id = target_workspace
    and public.is_workspace_member(workspace.id);
$$;

create or replace function public.require_plan_feature(
  target_project uuid,
  feature_name text
)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not coalesce(
    public.has_plan_feature(public.project_workspace(target_project), feature_name),
    false
  ) then
    raise exception 'Feature % is not available on the current plan', feature_name;
  end if;
end;
$$;

create or replace function public.get_billing_overview(target_workspace uuid)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  result jsonb;
begin
  if not public.has_workspace_role(
    target_workspace,
    array['admin']::public.workspace_role[]
  ) then
    raise exception 'Insufficient permissions';
  end if;

  select jsonb_build_object(
    'workspace', jsonb_build_object(
      'id', workspace.id,
      'name', workspace.name,
      'plan', workspace.plan,
      'event_limit', workspace.event_limit
    ),
    'subscription', coalesce(to_jsonb(subscription), '{}'::jsonb),
    'entitlements', to_jsonb(entitlement),
    'usage', jsonb_build_object(
      'events', (
        select count(*)
        from public.events event
        join public.projects project on project.id = event.project_id
        where project.workspace_id = target_workspace
          and event.received_at >= date_trunc('month', now())
      ),
      'ai_requests', (
        select count(*)
        from public.ai_requests request
        join public.projects project on project.id = request.project_id
        where project.workspace_id = target_workspace
          and request.created_at >= date_trunc('month', now())
      )
    )
  )
  into result
  from public.workspaces workspace
  join public.plan_entitlements entitlement on entitlement.plan = workspace.plan
  left join public.subscriptions subscription on subscription.workspace_id = workspace.id
  where workspace.id = target_workspace;

  return result;
end;
$$;

create or replace function public.process_stripe_subscription_event(
  stripe_event_id text,
  event_type text,
  target_workspace uuid,
  customer_id text,
  subscription_id text,
  price_id text,
  subscription_status text,
  period_end timestamptz,
  cancel_at_period_end boolean,
  resolved_plan public.subscription_plan,
  resolved_interval text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  inserted_event integer;
  effective_plan public.subscription_plan;
begin
  insert into public.billing_webhook_events (
    stripe_event_id, event_type, workspace_id
  )
  values (stripe_event_id, event_type, target_workspace)
  on conflict on constraint billing_webhook_events_pkey do nothing;
  get diagnostics inserted_event = row_count;

  if inserted_event = 0 then return false; end if;

  effective_plan := case
    when subscription_status in ('active', 'trialing', 'past_due') then resolved_plan
    else 'free'::public.subscription_plan
  end;

  insert into public.subscriptions (
    workspace_id,
    stripe_customer_id,
    stripe_subscription_id,
    stripe_price_id,
    plan,
    status,
    billing_interval,
    current_period_end,
    cancel_at_period_end,
    updated_at
  )
  values (
    target_workspace,
    customer_id,
    subscription_id,
    price_id,
    effective_plan,
    subscription_status,
    resolved_interval,
    period_end,
    cancel_at_period_end,
    now()
  )
  on conflict (workspace_id) do update set
    stripe_customer_id = excluded.stripe_customer_id,
    stripe_subscription_id = excluded.stripe_subscription_id,
    stripe_price_id = excluded.stripe_price_id,
    plan = excluded.plan,
    status = excluded.status,
    billing_interval = excluded.billing_interval,
    current_period_end = excluded.current_period_end,
    cancel_at_period_end = excluded.cancel_at_period_end,
    updated_at = now();

  update public.workspaces workspace
  set
    plan = effective_plan,
    event_limit = entitlement.event_limit,
    updated_at = now()
  from public.plan_entitlements entitlement
  where workspace.id = target_workspace
    and entitlement.plan = effective_plan;

  return true;
end;
$$;

create or replace function public.prepare_daily_usage_report(
  target_workspace uuid,
  target_date date default current_date - 1
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  result public.usage_reports%rowtype;
begin
  insert into public.usage_reports (
    workspace_id,
    usage_date,
    event_count,
    ai_request_count,
    stripe_meter_identifier
  )
  select
    target_workspace,
    target_date,
    (
      select count(*)
      from public.events event
      join public.projects project on project.id = event.project_id
      where project.workspace_id = target_workspace
        and event.received_at >= target_date
        and event.received_at < target_date + 1
    ),
    (
      select count(*)
      from public.ai_requests request
      join public.projects project on project.id = request.project_id
      where project.workspace_id = target_workspace
        and request.created_at >= target_date
        and request.created_at < target_date + 1
    ),
    'nebula-' || target_workspace || '-' || target_date
  on conflict (workspace_id, usage_date) do update set
    event_count = excluded.event_count,
    ai_request_count = excluded.ai_request_count
  returning * into result;

  return to_jsonb(result);
end;
$$;

revoke all on function public.process_stripe_subscription_event(
  text, text, uuid, text, text, text, text, timestamptz, boolean,
  public.subscription_plan, text
) from public, anon, authenticated;
grant execute on function public.process_stripe_subscription_event(
  text, text, uuid, text, text, text, text, timestamptz, boolean,
  public.subscription_plan, text
) to service_role;

revoke all on function public.prepare_daily_usage_report(uuid, date)
from public, anon, authenticated;
grant execute on function public.prepare_daily_usage_report(uuid, date)
to service_role;

revoke all on function public.get_billing_overview(uuid) from public, anon;
grant execute on function public.get_billing_overview(uuid) to authenticated;

revoke all on function public.has_plan_feature(uuid, text) from public, anon;
grant execute on function public.has_plan_feature(uuid, text) to authenticated;

revoke all on function public.require_plan_feature(uuid, text) from public, anon;
grant execute on function public.require_plan_feature(uuid, text) to authenticated;
