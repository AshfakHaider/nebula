import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders, json } from '../_shared/http.ts';

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const authorization = request.headers.get('Authorization');
  if (!authorization) return json({ error: 'Authentication required' }, 401);

  try {
    const { project_id: projectId } = await request.json() as { project_id?: string };
    if (!projectId) return json({ error: 'project_id is required' }, 400);

    const client = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      {
        global: { headers: { Authorization: authorization } },
        auth: { persistSession: false, autoRefreshToken: false },
      },
    );
    const [anomalies, optimizations] = await Promise.all([
      client.rpc('detect_project_anomalies', { target_project: projectId }),
      client.rpc('evaluate_experiment_optimizations', { target_project: projectId }),
    ]);
    if (anomalies.error) throw anomalies.error;
    if (optimizations.error) throw optimizations.error;

    return json({
      anomalies_detected: anomalies.data,
      recommendations_created: optimizations.data,
    });
  } catch (error) {
    return json(
      { error: error instanceof Error ? error.message : 'Analysis failed' },
      400,
    );
  }
});
