begin;

insert into auth.users (id, email, raw_user_meta_data)
values (
  '11111111-1111-4111-8111-111111111111',
  'phase2@example.com',
  '{"full_name":"Phase Two Tester"}'::jsonb
);

select set_config(
  'request.jwt.claim.sub',
  '11111111-1111-4111-8111-111111111111',
  true
);

do $$
declare
  project_uuid uuid;
  raw_key text;
  ingestion jsonb;
  metrics jsonb;
  imported jsonb;
begin
  select id into project_uuid
  from public.projects
  where created_by = '11111111-1111-4111-8111-111111111111'
  limit 1;

  select api_key into raw_key
  from public.create_project_api_key(project_uuid, 'Smoke Test');

  ingestion := public.ingest_event_batch(
    raw_key,
    jsonb_build_array(
      jsonb_build_object(
        'external_id', 'evt_1',
        'event_name', 'signup',
        'user_key', 'user_1',
        'properties', jsonb_build_object('channel', 'Organic')
      ),
      jsonb_build_object(
        'external_id', 'evt_2',
        'event_name', 'purchase',
        'user_key', 'user_1',
        'properties', jsonb_build_object('channel', 'Organic', 'revenue', 49)
      )
    )
  );

  if (ingestion ->> 'accepted')::integer <> 2 then
    raise exception 'Expected 2 ingested events, got %', ingestion;
  end if;

  imported := public.import_event_batch(
    project_uuid,
    jsonb_build_array(jsonb_build_object(
      'external_id', 'evt_3',
      'event_name', 'activated',
      'user_key', 'user_1'
    ))
  );

  if (imported ->> 'accepted')::integer <> 1 then
    raise exception 'Expected 1 imported event, got %', imported;
  end if;

  metrics := public.get_dashboard_metrics(
    project_uuid,
    now() - interval '1 day',
    now() + interval '1 day'
  );

  if (metrics #>> '{totals,events}')::integer <> 3 then
    raise exception 'Expected 3 dashboard events, got %', metrics;
  end if;
end;
$$;

rollback;
