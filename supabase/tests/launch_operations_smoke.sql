begin;

insert into auth.users (id, email, raw_user_meta_data)
values (
  '55555555-5555-4555-8555-555555555555',
  'launch@example.com',
  '{"full_name":"Launch Tester"}'::jsonb
);

select set_config('request.jwt.claim.sub', '55555555-5555-4555-8555-555555555555', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

do $$
declare
  pref_count int;
  digest jsonb;
  workspace_uuid uuid;
  project_uuid uuid;
begin
  select workspace_id, id into workspace_uuid, project_uuid
  from public.projects
  where created_by = '55555555-5555-4555-8555-555555555555'
  limit 1;

  insert into public.events (project_id, event_name, user_key, properties, occurred_at)
  values
    (project_uuid, 'page_view', 'launch-user-1', '{"channel":"Organic"}'::jsonb, current_date - 3),
    (project_uuid, 'signup', 'launch-user-1', '{"channel":"Organic"}'::jsonb, current_date - 3),
    (project_uuid, 'purchase', 'launch-user-1', '{"channel":"Organic","revenue":99}'::jsonb, current_date - 2);

  select count(*)
  into pref_count
  from public.email_preferences
  where workspace_id = workspace_uuid
    and user_id = '55555555-5555-4555-8555-555555555555';

  if pref_count <> 1 then
    raise exception 'Expected email preference row for admin, found %', pref_count;
  end if;

  update public.email_preferences
  set weekly_reports_enabled = false
  where workspace_id = workspace_uuid
    and user_id = '55555555-5555-4555-8555-555555555555';

  select public.prepare_weekly_workspace_report(
    workspace_uuid,
    current_date - 7
  )
  into digest;

  if digest->'workspace'->>'name' is distinct from 'Launch Tester''s Workspace' then
    raise exception 'Unexpected workspace digest: %', digest;
  end if;

  if not (digest ? 'totals') or not (digest ? 'top_channels') or not (digest ? 'anomalies') then
    raise exception 'Digest is missing required keys: %', digest;
  end if;
end;
$$;

rollback;
