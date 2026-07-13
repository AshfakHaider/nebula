interface SendEmailParams {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
}

interface WeeklyDigest {
  workspace?: { name?: string; plan?: string };
  period?: { start?: string; end?: string };
  totals?: { events?: number; users?: number; purchases?: number; revenue?: number };
  top_channels?: Array<{ channel: string; events: number; revenue: number }>;
  anomalies?: Array<{
    metric: string;
    severity: string;
    observed_value: number;
    expected_value: number;
  }>;
}

export function escapeHtml(value: unknown) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

export function renderWeeklyReportEmail(digest: WeeklyDigest) {
  const workspace = digest.workspace?.name || 'Nebula workspace';
  const totals = digest.totals || {};
  const channels = digest.top_channels || [];
  const anomalies = digest.anomalies || [];
  const revenue = Number(totals.revenue || 0).toLocaleString(undefined, {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  });

  const html = `
    <div style="font-family:Inter,Arial,sans-serif;background:#050507;color:#f4f4f5;padding:32px">
      <div style="max-width:640px;margin:auto;background:#12121a;border:1px solid rgba(255,255,255,.1);border-radius:20px;padding:28px">
        <p style="color:#bfff00;font-size:12px;letter-spacing:.16em;text-transform:uppercase;margin:0 0 12px">Nebula weekly report</p>
        <h1 style="font-size:28px;margin:0 0 8px">${escapeHtml(workspace)}</h1>
        <p style="color:#a1a1aa;margin:0 0 24px">${escapeHtml(digest.period?.start)} – ${escapeHtml(digest.period?.end)}</p>
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-bottom:24px">
          ${[
            ['Events', Number(totals.events || 0).toLocaleString()],
            ['Users', Number(totals.users || 0).toLocaleString()],
            ['Purchases', Number(totals.purchases || 0).toLocaleString()],
            ['Revenue', revenue],
          ].map(([label, value]) => `
            <div style="background:#050507;border-radius:14px;padding:16px">
              <p style="color:#a1a1aa;font-size:12px;margin:0 0 6px">${label}</p>
              <p style="font-size:22px;margin:0;color:#f4f4f5">${value}</p>
            </div>
          `).join('')}
        </div>
        <h2 style="font-size:18px;margin:0 0 12px">Top channels</h2>
        ${channels.length ? channels.map((channel) => `
          <p style="margin:0 0 8px;color:#d4d4d8">${escapeHtml(channel.channel)} · ${Number(channel.events).toLocaleString()} events · $${Number(channel.revenue || 0).toLocaleString()}</p>
        `).join('') : '<p style="color:#a1a1aa">No channel activity yet.</p>'}
        <h2 style="font-size:18px;margin:24px 0 12px">Anomalies</h2>
        ${anomalies.length ? anomalies.map((anomaly) => `
          <p style="margin:0 0 8px;color:#d4d4d8">${escapeHtml(anomaly.severity)} ${escapeHtml(anomaly.metric)}: ${Number(anomaly.observed_value).toFixed(1)} observed vs ${Number(anomaly.expected_value).toFixed(1)} expected</p>
        `).join('') : '<p style="color:#a1a1aa">No anomalies detected this week.</p>'}
        <p style="color:#71717a;font-size:12px;margin-top:28px">You can change email preferences in Nebula Settings.</p>
      </div>
    </div>
  `;

  const text = [
    `Nebula weekly report: ${workspace}`,
    `${digest.period?.start || ''} – ${digest.period?.end || ''}`,
    `Events: ${Number(totals.events || 0).toLocaleString()}`,
    `Users: ${Number(totals.users || 0).toLocaleString()}`,
    `Purchases: ${Number(totals.purchases || 0).toLocaleString()}`,
    `Revenue: ${revenue}`,
  ].join('\n');

  return { html, text };
}

export async function sendEmail({ to, subject, html, text }: SendEmailParams) {
  const apiKey = Deno.env.get('RESEND_API_KEY');
  const from = Deno.env.get('RESEND_FROM') || 'Nebula <onboarding@resend.dev>';
  if (!apiKey) throw new Error('RESEND_API_KEY is not configured');

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from, to: Array.isArray(to) ? to : [to], subject, html, text }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload?.message || payload?.error || 'Resend email request failed');
  }
  return payload;
}
