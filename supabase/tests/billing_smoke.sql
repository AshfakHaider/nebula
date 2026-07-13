begin;

insert into auth.users (id, email, raw_user_meta_data)
values (
  '33333333-3333-4333-8333-333333333333',
  'billing@example.com',
  '{"full_name":"Billing Tester"}'::jsonb
);

select set_config(
  'request.jwt.claim.sub',
  '33333333-3333-4333-8333-333333333333',
  true
);

do $$
declare
  workspace_uuid uuid;
  project_uuid uuid;
  overview jsonb;
  processed boolean;
  duplicate_processed boolean;
  usage jsonb;
begin
  select workspace_id, id into workspace_uuid, project_uuid
  from public.projects
  where created_by = '33333333-3333-4333-8333-333333333333'
  limit 1;

  overview := public.get_billing_overview(workspace_uuid);
  if overview #>> '{workspace,plan}' <> 'free' then
    raise exception 'Expected initial free plan, got %', overview;
  end if;

  processed := public.process_stripe_subscription_event(
    'evt_phase4_1',
    'customer.subscription.created',
    workspace_uuid,
    'cus_phase4',
    'sub_phase4',
    'price_growth_monthly',
    'active',
    now() + interval '1 month',
    false,
    'growth',
    'month'
  );
  if not processed then raise exception 'Expected webhook to process'; end if;

  duplicate_processed := public.process_stripe_subscription_event(
    'evt_phase4_1',
    'customer.subscription.created',
    workspace_uuid,
    'cus_phase4',
    'sub_phase4',
    'price_growth_monthly',
    'active',
    now() + interval '1 month',
    false,
    'growth',
    'month'
  );
  if duplicate_processed then raise exception 'Duplicate webhook was processed'; end if;

  if (select plan from public.workspaces where id = workspace_uuid) <> 'growth' then
    raise exception 'Workspace was not upgraded';
  end if;
  if not public.has_plan_feature(workspace_uuid, 'auto_optimization') then
    raise exception 'Growth entitlement was not applied';
  end if;

  usage := public.prepare_daily_usage_report(workspace_uuid, current_date);
  if usage ->> 'stripe_meter_identifier' is null then
    raise exception 'Usage report was not prepared';
  end if;
end;
$$;

rollback;
