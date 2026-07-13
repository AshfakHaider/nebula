import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders, json } from '../_shared/http.ts';
import { renderWeeklyReportEmail, sendEmail } from '../_shared/email.ts';

interface SendEmailRequest {
  workspace_id?: string;
  week_start?: string;
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const authorization = request.headers.get('Authorization');
  if (!authorization) return json({ error: 'Authentication required' }, 401);

  const client = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );

  try {
    const { data: authData, error: authError } = await client.auth.getUser();
    if (authError || !authData.user?.email) return json({ error: 'Invalid session' }, 401);

    const body = await request.json() as SendEmailRequest;
    if (!body.workspace_id) return json({ error: 'workspace_id is required' }, 400);

    const { data: digest, error: digestError } = await client.rpc('prepare_weekly_workspace_report', {
      target_workspace: body.workspace_id,
      target_week_start: body.week_start,
    });
    if (digestError) throw digestError;

    const { html, text } = renderWeeklyReportEmail(digest);
    await sendEmail({
      to: authData.user.email,
      subject: `${digest.workspace?.name || 'Nebula'} test weekly report`,
      html,
      text,
    });

    return json({ sent: true });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'Email failed' }, 400);
  }
});
