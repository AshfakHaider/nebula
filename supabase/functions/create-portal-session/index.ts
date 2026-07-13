import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders, json } from '../_shared/http.ts';
import { stripeRequest } from '../_shared/stripe.ts';

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const authorization = request.headers.get('Authorization');
  if (!authorization) return json({ error: 'Authentication required' }, 401);

  try {
    const { workspace_id: workspaceId } = await request.json() as { workspace_id?: string };
    if (!workspaceId) return json({ error: 'workspace_id is required' }, 400);

    const client = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      {
        global: { headers: { Authorization: authorization } },
        auth: { persistSession: false, autoRefreshToken: false },
      },
    );
    const { data, error } = await client.rpc('get_billing_overview', {
      target_workspace: workspaceId,
    });
    if (error) return json({ error: error.message }, 403);
    const customerId = data?.subscription?.stripe_customer_id;
    if (!customerId) return json({ error: 'No Stripe customer exists for this workspace' }, 409);

    const appUrl = (Deno.env.get('APP_URL') || 'http://localhost:3000').replace(/\/$/, '');
    const session = await stripeRequest(
      '/billing_portal/sessions',
      Deno.env.get('STRIPE_SECRET_KEY')!,
      new URLSearchParams({
        customer: customerId,
        return_url: `${appUrl}/dashboard`,
      }),
    );
    return json({ url: session.url });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'Portal failed' }, 400);
  }
});
