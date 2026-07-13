import { createClient } from 'npm:@supabase/supabase-js@2';
import { json } from '../_shared/http.ts';
import { renderWeeklyReportEmail, sendEmail } from '../_shared/email.ts';

interface WeeklyReportRequest {
  workspace_id?: string;
  week_start?: string;
  dry_run?: boolean;
}

function subjectFor(digest: { workspace?: { name?: string }; period?: { start?: string } }) {
  const workspaceName = digest.workspace?.name || 'Nebula';
  return `${workspaceName} weekly analytics report`;
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  if (request.headers.get('x-cron-secret') !== Deno.env.get('CRON_SECRET')) {
    return json({ error: 'Unauthorized' }, 401);
  }

  try {
    const body = await request.json().catch(() => ({})) as WeeklyReportRequest;
    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );

    let workspaceQuery = admin.from('workspaces').select('id, name, plan').order('created_at');
    if (body.workspace_id) workspaceQuery = workspaceQuery.eq('id', body.workspace_id);
    const { data: workspaces, error: workspaceError } = await workspaceQuery;
    if (workspaceError) throw workspaceError;

    const results: Array<{ workspace_id: string; sent: number; skipped: number; errors: number }> = [];

    for (const workspace of workspaces || []) {
      const { data: digest, error: digestError } = await admin.rpc('prepare_weekly_workspace_report', {
        target_workspace: workspace.id,
        target_week_start: body.week_start,
      });
      if (digestError) throw digestError;

      const { data: members, error: membersError } = await admin
        .from('workspace_members')
        .select('user_id, role')
        .eq('workspace_id', workspace.id)
        .in('role', ['admin', 'analyst']);
      if (membersError) throw membersError;

      const memberIds = (members || []).map((member) => member.user_id);
      const { data: preferences } = memberIds.length
        ? await admin
            .from('email_preferences')
            .select('user_id, weekly_reports_enabled')
            .eq('workspace_id', workspace.id)
            .in('user_id', memberIds)
        : { data: [] };
      const preferenceMap = new Map((preferences || []).map((pref) => [pref.user_id, pref.weekly_reports_enabled]));

      let sent = 0;
      let skipped = 0;
      let errors = 0;
      const subject = subjectFor(digest);
      const { html, text } = renderWeeklyReportEmail(digest);

      for (const member of members || []) {
        if (preferenceMap.get(member.user_id) === false) {
          skipped += 1;
          continue;
        }

        const { data: userResult, error: userError } = await admin.auth.admin.getUserById(member.user_id);
        const email = userResult?.user?.email;
        if (userError || !email) {
          skipped += 1;
          continue;
        }

        try {
          if (!body.dry_run) {
            await sendEmail({ to: email, subject, html, text });
          }
          await admin.from('weekly_reports').upsert({
            workspace_id: workspace.id,
            report_week_start: digest.period.start,
            recipient_user_id: member.user_id,
            recipient_email: email,
            subject,
            summary: digest,
            sent_at: body.dry_run ? null : new Date().toISOString(),
            error: null,
          });
          sent += 1;
        } catch (error) {
          errors += 1;
          await admin.from('weekly_reports').upsert({
            workspace_id: workspace.id,
            report_week_start: digest.period.start,
            recipient_user_id: member.user_id,
            recipient_email: email,
            subject,
            summary: digest,
            error: error instanceof Error ? error.message : 'Email failed',
          });
        }
      }

      results.push({ workspace_id: workspace.id, sent, skipped, errors });
    }

    return json({ processed: results.length, results });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'Weekly report failed' }, 400);
  }
});
