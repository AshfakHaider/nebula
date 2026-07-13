import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders, json } from '../_shared/http.ts';
import { resolvePrice, stripeRequest } from '../_shared/stripe.ts';

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const authorization = request.headers.get('Authorization');
  if (!authorization) return json({ error: 'Authentication required' }, 401);

  try {
    const body = await request.json() as {
      workspace_id?: string;
      plan?: 'starter' | 'growth';
      interval?: 'month' | 'year';
    };
    if (!body.workspace_id || !body.plan || !['starter', 'growth'].includes(body.plan)) {
      return json({ error: 'Valid workspace_id and plan are required' }, 400);
    }
    const interval = body.interval === 'year' ? 'year' : 'month';

    const client = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      {
        global: { headers: { Authorization: authorization } },
        auth: { persistSession: false, autoRefreshToken: false },
      },
    );
    const [{ data: userData, error: userError }, overviewResult] = await Promise.all([
      client.auth.getUser(),
      client.rpc('get_billing_overview', { target_workspace: body.workspace_id }),
    ]);
    if (userError || !userData.user) return json({ error: 'Invalid session' }, 401);
    if (overviewResult.error) return json({ error: overviewResult.error.message }, 403);

    const overview = overviewResult.data as {
      subscription?: { stripe_customer_id?: string };
    };
    const appUrl = (Deno.env.get('APP_URL') || 'http://localhost:3000').replace(/\/$/, '');
    const params = new URLSearchParams({
      mode: 'subscription',
      'line_items[0][price]': resolvePrice(body.plan, interval),
      'line_items[0][quantity]': '1',
      success_url: `${appUrl}/dashboard?billing=success`,
      cancel_url: `${appUrl}/dashboard?billing=cancelled`,
      client_reference_id: body.workspace_id,
      'metadata[workspace_id]': body.workspace_id,
      'subscription_data[metadata][workspace_id]': body.workspace_id,
      allow_promotion_codes: 'true',
      billing_address_collection: 'auto',
    });
    if (overview.subscription?.stripe_customer_id) {
      params.set('customer', overview.subscription.stripe_customer_id);
    } else if (userData.user.email) {
      params.set('customer_email', userData.user.email);
    }

    const session = await stripeRequest(
      '/checkout/sessions',
      Deno.env.get('STRIPE_SECRET_KEY')!,
      params,
    );
    return json({ url: session.url });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'Checkout failed' }, 400);
  }
});
