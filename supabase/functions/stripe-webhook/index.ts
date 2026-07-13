import { createClient } from 'npm:@supabase/supabase-js@2';
import { json } from '../_shared/http.ts';
import {
  resolvePlanFromPrice,
  stripeRequest,
  verifyStripeSignature,
} from '../_shared/stripe.ts';

interface StripeSubscription {
  id: string;
  customer: string | { id: string };
  status: string;
  metadata?: { workspace_id?: string };
  current_period_end?: number;
  cancel_at_period_end?: boolean;
  items?: { data?: Array<{ price?: { id?: string }; current_period_end?: number }> };
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const rawBody = await request.text();
  const signature = request.headers.get('stripe-signature') || '';
  const webhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET') || '';
  if (!webhookSecret || !await verifyStripeSignature(rawBody, signature, webhookSecret)) {
    return json({ error: 'Invalid Stripe signature' }, 400);
  }

  try {
    const event = JSON.parse(rawBody);
    let subscription: StripeSubscription | null = null;

    if (event.type.startsWith('customer.subscription.')) {
      subscription = event.data.object as StripeSubscription;
    } else if (event.type === 'checkout.session.completed' && event.data.object.subscription) {
      subscription = await stripeRequest(
        `/subscriptions/${event.data.object.subscription}?expand[]=items.data.price`,
        Deno.env.get('STRIPE_SECRET_KEY')!,
        undefined,
        'GET',
      ) as StripeSubscription;
    } else {
      return json({ received: true, handled: false });
    }

    const workspaceId =
      subscription.metadata?.workspace_id ||
      event.data.object.metadata?.workspace_id ||
      event.data.object.client_reference_id;
    const priceId = subscription.items?.data?.[0]?.price?.id;
    const resolved = priceId ? resolvePlanFromPrice(priceId) : null;
    if (!workspaceId || !priceId || !resolved) {
      throw new Error('Subscription is missing recognized workspace or price metadata');
    }

    const periodEnd =
      subscription.current_period_end ||
      subscription.items?.data?.[0]?.current_period_end;
    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const { data, error } = await admin.rpc('process_stripe_subscription_event', {
      stripe_event_id: event.id,
      event_type: event.type,
      target_workspace: workspaceId,
      customer_id: typeof subscription.customer === 'string'
        ? subscription.customer
        : (subscription.customer as { id: string }).id,
      subscription_id: subscription.id,
      price_id: priceId,
      subscription_status: subscription.status,
      period_end: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
      cancel_at_period_end: Boolean(subscription.cancel_at_period_end),
      resolved_plan: resolved.plan,
      resolved_interval: resolved.interval,
    });
    if (error) throw error;

    return json({ received: true, processed: data });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'Webhook failed' }, 400);
  }
});
