import { createClient } from 'npm:@supabase/supabase-js@2';
import { json } from '../_shared/http.ts';
import { stripeRequest } from '../_shared/stripe.ts';

Deno.serve(async (request) => {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  if (request.headers.get('x-cron-secret') !== Deno.env.get('CRON_SECRET')) {
    return json({ error: 'Unauthorized' }, 401);
  }

  try {
    const body = await request.json() as { workspace_id?: string; usage_date?: string };
    if (!body.workspace_id) return json({ error: 'workspace_id is required' }, 400);

    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const [{ data: subscription }, reportResult] = await Promise.all([
      admin
        .from('subscriptions')
        .select('stripe_customer_id, status')
        .eq('workspace_id', body.workspace_id)
        .maybeSingle(),
      admin.rpc('prepare_daily_usage_report', {
        target_workspace: body.workspace_id,
        target_date: body.usage_date,
      }),
    ]);
    if (reportResult.error) throw reportResult.error;
    if (!subscription?.stripe_customer_id || !['active', 'trialing', 'past_due'].includes(subscription.status)) {
      return json({ reported: false, reason: 'No billable Stripe subscription' });
    }

    const report = reportResult.data;
    const events = Number(report.event_count || 0);
    if (events > 0 && Deno.env.get('STRIPE_EVENT_METER_NAME')) {
      await stripeRequest(
        '/billing/meter_events',
        Deno.env.get('STRIPE_SECRET_KEY')!,
        new URLSearchParams({
          event_name: Deno.env.get('STRIPE_EVENT_METER_NAME')!,
          identifier: report.stripe_meter_identifier,
          'payload[stripe_customer_id]': subscription.stripe_customer_id,
          'payload[value]': String(events),
        }),
      );
    }

    await admin
      .from('usage_reports')
      .update({ reported_at: new Date().toISOString() })
      .eq('id', report.id);

    return json({ reported: true, events });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'Usage report failed' }, 400);
  }
});
