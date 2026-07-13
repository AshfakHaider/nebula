create table public.email_preferences (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  weekly_reports_enabled boolean not null default true,
  anomaly_alerts_enabled boolean not null default true,
  billing_alerts_enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create table public.weekly_reports (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  report_week_start date not null,
  recipient_user_id uuid not null references auth.users(id) on delete cascade,
  recipient_email text not null,
  subject text not null,
  summary jsonb not null default '{}'::jsonb,
  sent_at timestamptz,
  error text,
  created_at timestamptz not null default now(),
  unique (workspace_id, report_week_start, recipient_user_id)
);

create index weekly_reports_workspace_idx on public.weekly_reports(workspace_id, report_week_start desc);
create index email_preferences_user_idx on public.email_preferences(user_id);

alter table public.email_preferences enable row level security;
alter table public.weekly_reports enable row level security;

create policy "email_preferences_select_own" on public.email_preferences
for select to authenticated
using (user_id = (select auth.uid()) or public.has_workspace_role(workspace_id, array['admin']::public.workspace_role[]));

create policy "email_preferences_insert_own" on public.email_preferences
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and public.is_workspace_member(workspace_id)
);

create policy "email_preferences_update_own" on public.email_preferences
for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()) and public.is_workspace_member(workspace_id));

create policy "weekly_reports_select_workspace" on public.weekly_reports
for select to authenticated
using (
  recipient_user_id = (select auth.uid())
  or public.has_workspace_role(workspace_id, array['admin']::public.workspace_role[])
);

create or replace function public.ensure_email_preferences()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.email_preferences(workspace_id, user_id)
  values (new.workspace_id, new.user_id)
  on conflict (workspace_id, user_id) do nothing;
  return new;
end;
$$;

create trigger on_workspace_member_email_preferences
after insert on public.workspace_members
for each row execute procedure public.ensure_email_preferences();

insert into public.email_preferences(workspace_id, user_id)
select workspace_id, user_id
from public.workspace_members
on conflict (workspace_id, user_id) do nothing;

create or replace function public.prepare_weekly_workspace_report(
  target_workspace uuid,
  target_week_start date default (date_trunc('week', now())::date - 7)
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  week_end date := target_week_start + 7;
  digest jsonb;
begin
  if auth.role() = 'authenticated' and not public.is_workspace_member(target_workspace) then
    raise exception 'Not authorized for workspace %', target_workspace;
  end if;

  select jsonb_build_object(
    'workspace', jsonb_build_object(
      'id', w.id,
      'name', w.name,
      'plan', w.plan
    ),
    'period', jsonb_build_object(
      'start', target_week_start,
      'end', week_end
    ),
    'totals', (
      select jsonb_build_object(
        'events', count(*),
        'users', count(distinct nullif(e.user_key, '')),
        'purchases', count(*) filter (where e.event_name in ('purchase', 'checkout_completed')),
        'revenue', coalesce(sum(
          case
            when e.properties->>'revenue' ~ '^-?[0-9]+(\.[0-9]+)?$' then (e.properties->>'revenue')::numeric
            else 0
          end
        ) filter (where e.event_name in ('purchase', 'checkout_completed')), 0)
      )
      from public.events e
      join public.projects p on p.id = e.project_id
      where p.workspace_id = w.id
        and e.occurred_at >= target_week_start::timestamptz
        and e.occurred_at < week_end::timestamptz
    ),
    'top_channels', coalesce((
      select jsonb_agg(jsonb_build_object('channel', channel, 'events', events, 'revenue', revenue))
      from (
        select
          coalesce(nullif(e.properties->>'channel', ''), 'Direct') as channel,
          count(*) as events,
          coalesce(sum(
            case
              when e.properties->>'revenue' ~ '^-?[0-9]+(\.[0-9]+)?$' then (e.properties->>'revenue')::numeric
              else 0
            end
          ) filter (where e.event_name in ('purchase', 'checkout_completed')), 0) as revenue
        from public.events e
        join public.projects p on p.id = e.project_id
        where p.workspace_id = w.id
          and e.occurred_at >= target_week_start::timestamptz
          and e.occurred_at < week_end::timestamptz
        group by 1
        order by events desc
        limit 5
      ) channels
    ), '[]'::jsonb),
    'anomalies', coalesce((
      select jsonb_agg(jsonb_build_object(
        'metric', a.metric,
        'severity', a.severity,
        'observed_value', a.observed_value,
        'expected_value', a.expected_value,
        'period_end', a.period_end
      ) order by a.created_at desc)
      from public.anomalies a
      join public.projects p on p.id = a.project_id
      where p.workspace_id = w.id
        and a.created_at >= target_week_start::timestamptz
        and a.created_at < week_end::timestamptz
      limit 8
    ), '[]'::jsonb)
  )
  into digest
  from public.workspaces w
  where w.id = target_workspace;

  if digest is null then
    raise exception 'Workspace not found';
  end if;

  return digest;
end;
$$;

grant select, insert, update on public.email_preferences to authenticated;
grant select on public.weekly_reports to authenticated;
grant execute on function public.prepare_weekly_workspace_report(uuid, date) to authenticated, service_role;
