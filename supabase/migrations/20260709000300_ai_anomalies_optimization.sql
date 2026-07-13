create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'New conversation',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) between 1 and 20000),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.ai_requests (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.anomalies (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  metric text not null check (metric in ('events', 'users', 'revenue', 'conversion')),
  observed_value numeric not null,
  expected_value numeric not null,
  z_score numeric not null,
  severity text not null check (severity in ('low', 'medium', 'high')),
  status text not null default 'open' check (status in ('open', 'acknowledged', 'resolved')),
  period_start timestamptz not null,
  period_end timestamptz not null,
  created_at timestamptz not null default now(),
  unique (project_id, metric, period_end)
);

create table public.optimization_rules (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  name text not null,
  metric text not null default 'conversion',
  minimum_sample_size integer not null default 100 check (minimum_sample_size >= 20),
  minimum_lift_percent numeric not null default 5 check (minimum_lift_percent >= 0),
  confidence_threshold numeric not null default 1.96 check (confidence_threshold between 1 and 5),
  auto_apply boolean not null default false,
  enabled boolean not null default true,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.optimization_actions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  experiment_id uuid references public.experiments(id) on delete cascade,
  rule_id uuid references public.optimization_rules(id) on delete set null,
  action_type text not null check (action_type in ('declare_winner', 'pause_experiment', 'investigate_anomaly')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'applied', 'failed')),
  payload jsonb not null default '{}'::jsonb,
  rationale text not null,
  estimated_impact numeric,
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now()
);

create index ai_conversations_user_idx on public.ai_conversations(user_id, updated_at desc);
create index ai_messages_conversation_idx on public.ai_messages(conversation_id, created_at);
create index ai_requests_project_month_idx on public.ai_requests(project_id, created_at);
create index anomalies_project_idx on public.anomalies(project_id, created_at desc);
create index optimization_actions_project_idx on public.optimization_actions(project_id, created_at desc);
create unique index optimization_actions_one_pending
  on public.optimization_actions(experiment_id, action_type)
  where status = 'pending';

alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;
alter table public.ai_requests enable row level security;
alter table public.anomalies enable row level security;
alter table public.optimization_rules enable row level security;
alter table public.optimization_actions enable row level security;

create policy "conversations_manage_own" on public.ai_conversations
for all to authenticated
using (
  user_id = (select auth.uid())
  and public.is_workspace_member(public.project_workspace(project_id))
)
with check (
  user_id = (select auth.uid())
  and public.is_workspace_member(public.project_workspace(project_id))
);

create policy "messages_manage_own_conversations" on public.ai_messages
for all to authenticated
using (
  exists (
    select 1 from public.ai_conversations conversation
    where conversation.id = ai_messages.conversation_id
      and conversation.user_id = (select auth.uid())
  )
)
with check (
  exists (
    select 1 from public.ai_conversations conversation
    where conversation.id = ai_messages.conversation_id
      and conversation.user_id = (select auth.uid())
  )
);

create or replace function public.consume_ai_request(target_project uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  monthly_limit integer;
  current_usage integer;
begin
  if not public.is_workspace_member(public.project_workspace(target_project)) then
    raise exception 'Project not found';
  end if;

  select entitlement.ai_request_limit into monthly_limit
  from public.workspaces workspace
  join public.plan_entitlements entitlement on entitlement.plan = workspace.plan
  where workspace.id = public.project_workspace(target_project);

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(target_project::text || ':ai', 0)
  );

  select count(*) into current_usage
  from public.ai_requests
  where project_id = target_project
    and created_at >= date_trunc('month', now());

  if current_usage >= monthly_limit then
    raise exception 'Monthly AI request limit exceeded';
  end if;

  insert into public.ai_requests (project_id, user_id)
  values (target_project, (select auth.uid()));

  return monthly_limit - current_usage - 1;
end;
$$;

create policy "anomalies_read_member" on public.anomalies
for select to authenticated
using (public.is_workspace_member(public.project_workspace(project_id)));

create policy "anomalies_update_analyst" on public.anomalies
for update to authenticated
using (
  public.has_workspace_role(
    public.project_workspace(project_id),
    array['admin','analyst']::public.workspace_role[]
  )
)
with check (
  public.has_workspace_role(
    public.project_workspace(project_id),
    array['admin','analyst']::public.workspace_role[]
  )
);

create policy "rules_read_member" on public.optimization_rules
for select to authenticated
using (public.is_workspace_member(public.project_workspace(project_id)));

create policy "rules_manage_analyst" on public.optimization_rules
for all to authenticated
using (
  public.has_workspace_role(
    public.project_workspace(project_id),
    array['admin','analyst']::public.workspace_role[]
  )
)
with check (
  created_by = (select auth.uid())
  and public.has_workspace_role(
    public.project_workspace(project_id),
    array['admin','analyst']::public.workspace_role[]
  )
);

create policy "actions_read_member" on public.optimization_actions
for select to authenticated
using (public.is_workspace_member(public.project_workspace(project_id)));

create policy "actions_update_analyst" on public.optimization_actions
for update to authenticated
using (
  public.has_workspace_role(
    public.project_workspace(project_id),
    array['admin','analyst']::public.workspace_role[]
  )
)
with check (
  public.has_workspace_role(
    public.project_workspace(project_id),
    array['admin','analyst']::public.workspace_role[]
  )
);

create or replace function public.detect_project_anomalies(
  target_project uuid,
  target_day date default current_date - 1
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  detected integer := 0;
begin
  perform public.require_plan_feature(target_project, 'anomaly_detection');

  if not public.has_workspace_role(
    public.project_workspace(target_project),
    array['admin','analyst']::public.workspace_role[]
  ) then
    raise exception 'Insufficient permissions';
  end if;

  with daily as (
    select
      occurred_at::date as day,
      count(*)::numeric as events,
      count(distinct user_key)::numeric as users,
      coalesce(sum(
        case when event_name = 'purchase'
          then nullif(properties ->> 'revenue', '')::numeric
          else 0 end
      ), 0)::numeric as revenue
    from public.events
    where project_id = target_project
      and occurred_at >= target_day - 14
      and occurred_at < target_day + 1
    group by 1
  ),
  metric_values as (
    select day, 'events'::text as metric, events as value from daily
    union all select day, 'users', users from daily
    union all select day, 'revenue', revenue from daily
  ),
  baseline as (
    select
      metric,
      avg(value) filter (where day < target_day) as expected,
      stddev_samp(value) filter (where day < target_day) as deviation,
      max(value) filter (where day = target_day) as observed
    from metric_values
    group by metric
  ),
  candidates as (
    select
      metric,
      observed,
      expected,
      (observed - expected) / nullif(deviation, 0) as z_score
    from baseline
    where observed is not null and expected is not null and deviation is not null
  ),
  inserted as (
    insert into public.anomalies (
      project_id,
      metric,
      observed_value,
      expected_value,
      z_score,
      severity,
      period_start,
      period_end
    )
    select
      target_project,
      metric,
      observed,
      expected,
      z_score,
      case
        when abs(z_score) >= 4 then 'high'
        when abs(z_score) >= 3 then 'medium'
        else 'low'
      end,
      target_day::timestamptz,
      (target_day + 1)::timestamptz
    from candidates
    where abs(z_score) >= 2.5
    on conflict (project_id, metric, period_end)
    do update set
      observed_value = excluded.observed_value,
      expected_value = excluded.expected_value,
      z_score = excluded.z_score,
      severity = excluded.severity
    returning 1
  )
  select count(*) into detected from inserted;

  insert into public.optimization_actions (
    project_id,
    action_type,
    payload,
    rationale,
    estimated_impact
  )
  select
    anomaly.project_id,
    'investigate_anomaly',
    jsonb_build_object('anomaly_id', anomaly.id, 'metric', anomaly.metric),
    format(
      '%s moved to %s versus an expected %s (z-score %s).',
      anomaly.metric,
      round(anomaly.observed_value, 2),
      round(anomaly.expected_value, 2),
      round(anomaly.z_score, 2)
    ),
    abs(anomaly.observed_value - anomaly.expected_value)
  from public.anomalies anomaly
  where anomaly.project_id = target_project
    and anomaly.period_end = (target_day + 1)::timestamptz
    and not exists (
      select 1 from public.optimization_actions action
      where action.payload ->> 'anomaly_id' = anomaly.id::text
        and action.status = 'pending'
    );

  return detected;
end;
$$;

create or replace function public.evaluate_experiment_optimizations(
  target_project uuid
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  created_count integer := 0;
begin
  perform public.require_plan_feature(target_project, 'auto_optimization');

  if not public.has_workspace_role(
    public.project_workspace(target_project),
    array['admin','analyst']::public.workspace_role[]
  ) then
    raise exception 'Insufficient permissions';
  end if;

  with variant_stats as (
    select
      experiment.id as experiment_id,
      event.properties ->> 'variant' as variant,
      count(distinct event.user_key) filter (
        where event.event_name = 'experiment_view'
      )::numeric as visitors,
      count(distinct event.user_key) filter (
        where event.event_name = 'purchase'
      )::numeric as conversions
    from public.experiments experiment
    join public.events event
      on event.project_id = experiment.project_id
      and event.properties ->> 'experiment_id' = experiment.id::text
      and event.occurred_at >= experiment.started_at
    where experiment.project_id = target_project
      and experiment.status = 'running'
      and event.properties ? 'variant'
    group by experiment.id, event.properties ->> 'variant'
  ),
  ranked as (
    select
      *,
      conversions / nullif(visitors, 0) as conversion_rate,
      row_number() over (
        partition by experiment_id
        order by conversions / nullif(visitors, 0) desc
      ) as rank
    from variant_stats
    where visitors >= 100
  ),
  comparisons as (
    select
      winner.experiment_id,
      winner.variant as winner,
      runner.variant as runner_up,
      winner.visitors as winner_visitors,
      runner.visitors as runner_visitors,
      winner.conversion_rate as winner_rate,
      runner.conversion_rate as runner_rate,
      ((winner.conversions + runner.conversions) /
        nullif(winner.visitors + runner.visitors, 0)) as pooled_rate
    from ranked winner
    join ranked runner
      on runner.experiment_id = winner.experiment_id
      and runner.rank = 2
    where winner.rank = 1
  ),
  significant as (
    select
      *,
      (winner_rate - runner_rate) /
      nullif(sqrt(
        pooled_rate * (1 - pooled_rate) *
        ((1 / winner_visitors) + (1 / runner_visitors))
      ), 0) as z_score,
      ((winner_rate - runner_rate) / nullif(runner_rate, 0)) * 100 as lift_percent
    from comparisons
  ),
  inserted as (
    insert into public.optimization_actions (
      project_id,
      experiment_id,
      action_type,
      payload,
      rationale,
      estimated_impact
    )
    select
      target_project,
      significant.experiment_id,
      'declare_winner',
      jsonb_build_object(
        'winner', significant.winner,
        'runner_up', significant.runner_up,
        'z_score', round(significant.z_score, 3),
        'lift_percent', round(significant.lift_percent, 2)
      ),
      format(
        'Variant %s leads %s by %s%% with z-score %s.',
        significant.winner,
        significant.runner_up,
        round(significant.lift_percent, 2),
        round(significant.z_score, 2)
      ),
      significant.lift_percent
    from significant
    where significant.z_score >= 1.96
      and significant.lift_percent >= 5
    on conflict (experiment_id, action_type) where status = 'pending'
    do nothing
    returning 1
  )
  select count(*) into created_count from inserted;

  return created_count;
end;
$$;

create or replace function public.approve_optimization_action(target_action uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  action_record public.optimization_actions;
begin
  select * into action_record
  from public.optimization_actions
  where id = target_action and status = 'pending'
  for update;

  if action_record.id is null or not public.has_workspace_role(
    public.project_workspace(action_record.project_id),
    array['admin','analyst']::public.workspace_role[]
  ) then
    raise exception 'Action not found or insufficient permissions';
  end if;

  update public.optimization_actions
  set status = 'applied', approved_by = (select auth.uid()), approved_at = now()
  where id = target_action;

  if action_record.action_type = 'declare_winner' and action_record.experiment_id is not null then
    update public.experiments
    set
      status = 'completed',
      ended_at = now(),
      updated_at = now()
    where id = action_record.experiment_id;
  end if;
end;
$$;

create or replace function public.get_nebula_ai_context(target_project uuid)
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

  select jsonb_build_object(
    'metrics', public.get_dashboard_metrics(
      target_project,
      now() - interval '30 days',
      now()
    ),
    'anomalies', coalesce((
      select jsonb_agg(to_jsonb(anomaly) order by anomaly.created_at desc)
      from (
        select metric, observed_value, expected_value, z_score, severity, status, period_end, created_at
        from public.anomalies
        where project_id = target_project
        order by created_at desc
        limit 10
      ) anomaly
    ), '[]'::jsonb),
    'experiments', coalesce((
      select jsonb_agg(to_jsonb(experiment) order by experiment.created_at desc)
      from (
        select id, name, status, primary_metric, started_at, ended_at, created_at
        from public.experiments
        where project_id = target_project
        order by created_at desc
        limit 10
      ) experiment
    ), '[]'::jsonb),
    'recommended_actions', coalesce((
      select jsonb_agg(to_jsonb(action) order by action.created_at desc)
      from (
        select id, action_type, rationale, estimated_impact, status, payload, created_at
        from public.optimization_actions
        where project_id = target_project and status = 'pending'
        order by created_at desc
        limit 10
      ) action
    ), '[]'::jsonb)
  ) into result;

  return result;
end;
$$;

revoke all on function public.detect_project_anomalies(uuid, date) from public, anon;
grant execute on function public.detect_project_anomalies(uuid, date) to authenticated;

revoke all on function public.evaluate_experiment_optimizations(uuid) from public, anon;
grant execute on function public.evaluate_experiment_optimizations(uuid) to authenticated;

revoke all on function public.approve_optimization_action(uuid) from public, anon;
grant execute on function public.approve_optimization_action(uuid) to authenticated;

revoke all on function public.get_nebula_ai_context(uuid) from public, anon;
grant execute on function public.get_nebula_ai_context(uuid) to authenticated;

revoke all on function public.consume_ai_request(uuid) from public, anon;
grant execute on function public.consume_ai_request(uuid) to authenticated;
