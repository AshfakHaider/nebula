begin;

insert into auth.users (id, email, raw_user_meta_data)
values (
  '22222222-2222-4222-8222-222222222222',
  'phase3@example.com',
  '{"full_name":"Phase Three Tester"}'::jsonb
);

select set_config(
  'request.jwt.claim.sub',
  '22222222-2222-4222-8222-222222222222',
  true
);

do $$
declare
  project_uuid uuid;
  experiment_uuid uuid;
  action_uuid uuid;
  anomaly_count integer;
  recommendation_count integer;
  context jsonb;
  remaining integer;
begin
  select id into project_uuid
  from public.projects
  where created_by = '22222222-2222-4222-8222-222222222222'
  limit 1;

  update public.workspaces
  set plan = 'growth', event_limit = 100000
  where id = public.project_workspace(project_uuid);

  insert into public.events (project_id, event_name, user_key, occurred_at)
  select
    project_uuid,
    'page_view',
    'baseline-' || day_offset || '-' || event_number,
    (current_date - 15 + day_offset)::timestamptz + interval '12 hours'
  from generate_series(0, 13) day_offset
  cross join lateral generate_series(1, 10 + day_offset) event_number;

  insert into public.events (project_id, event_name, user_key, occurred_at)
  select
    project_uuid,
    'page_view',
    'spike-' || event_number,
    (current_date - 1)::timestamptz + interval '12 hours'
  from generate_series(1, 100) event_number;

  anomaly_count := public.detect_project_anomalies(project_uuid, current_date - 1);
  if anomaly_count < 1 then
    raise exception 'Expected at least one anomaly';
  end if;

  insert into public.experiments (
    project_id,
    name,
    status,
    variants,
    started_at,
    created_by
  )
  values (
    project_uuid,
    'Phase 3 winner test',
    'running',
    '[{"id":"A"},{"id":"B"}]'::jsonb,
    now() - interval '1 day',
    '22222222-2222-4222-8222-222222222222'
  )
  returning id into experiment_uuid;

  insert into public.events (project_id, event_name, user_key, properties, occurred_at)
  select
    project_uuid,
    'experiment_view',
    variant || '-user-' || visitor,
    jsonb_build_object('experiment_id', experiment_uuid, 'variant', variant),
    now() - interval '1 hour'
  from (values ('A'), ('B')) variants(variant)
  cross join generate_series(1, 100) visitor;

  insert into public.events (project_id, event_name, user_key, properties, occurred_at)
  select
    project_uuid,
    'purchase',
    'A-user-' || visitor,
    jsonb_build_object('experiment_id', experiment_uuid, 'variant', 'A', 'revenue', 49),
    now() - interval '30 minutes'
  from generate_series(1, 10) visitor;

  insert into public.events (project_id, event_name, user_key, properties, occurred_at)
  select
    project_uuid,
    'purchase',
    'B-user-' || visitor,
    jsonb_build_object('experiment_id', experiment_uuid, 'variant', 'B', 'revenue', 49),
    now() - interval '30 minutes'
  from generate_series(1, 30) visitor;

  recommendation_count := public.evaluate_experiment_optimizations(project_uuid);
  if recommendation_count <> 1 then
    raise exception 'Expected one experiment recommendation, got %', recommendation_count;
  end if;

  select id into action_uuid
  from public.optimization_actions
  where experiment_id = experiment_uuid and action_type = 'declare_winner';

  perform public.approve_optimization_action(action_uuid);
  if (select status from public.experiments where id = experiment_uuid) <> 'completed' then
    raise exception 'Experiment winner approval was not applied';
  end if;

  context := public.get_nebula_ai_context(project_uuid);
  if jsonb_typeof(context -> 'metrics') <> 'object' then
    raise exception 'AI context is missing metrics';
  end if;

  remaining := public.consume_ai_request(project_uuid);
  if remaining <> 1999 then
    raise exception 'Expected 1999 Growth AI requests remaining, got %', remaining;
  end if;
end;
$$;

rollback;
