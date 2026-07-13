import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders, json } from '../_shared/http.ts';

interface IncomingEvent {
  external_id?: string;
  event_name: string;
  user_key?: string;
  properties?: Record<string, unknown>;
  occurred_at?: string;
}

function validateEvents(value: unknown): IncomingEvent[] {
  const events =
    Array.isArray(value) ? value :
    typeof value === 'object' && value !== null && Array.isArray((value as { events?: unknown }).events)
      ? (value as { events: unknown[] }).events
      : null;

  if (!events || events.length < 1 || events.length > 100) {
    throw new Error('Send between 1 and 100 events per request.');
  }

  return events.map((candidate, index) => {
    if (!candidate || typeof candidate !== 'object') {
      throw new Error(`Event ${index} must be an object.`);
    }

    const event = candidate as Record<string, unknown>;
    if (typeof event.event_name !== 'string' || event.event_name.length < 1 || event.event_name.length > 120) {
      throw new Error(`Event ${index} has an invalid event_name.`);
    }
    if (event.properties !== undefined && (
      typeof event.properties !== 'object' ||
      event.properties === null ||
      Array.isArray(event.properties)
    )) {
      throw new Error(`Event ${index} properties must be an object.`);
    }
    if (typeof event.occurred_at === 'string' && Number.isNaN(Date.parse(event.occurred_at))) {
      throw new Error(`Event ${index} has an invalid occurred_at timestamp.`);
    }

    return {
      external_id: typeof event.external_id === 'string' ? event.external_id : undefined,
      event_name: event.event_name,
      user_key: typeof event.user_key === 'string' ? event.user_key : undefined,
      properties: (event.properties as Record<string, unknown> | undefined) || {},
      occurred_at: typeof event.occurred_at === 'string' ? event.occurred_at : new Date().toISOString(),
    };
  });
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const authorization = request.headers.get('Authorization') || '';
  const apiKey = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
  if (!apiKey.startsWith('neb_live_')) {
    return json({ error: 'Use Authorization: Bearer neb_live_…' }, 401);
  }

  try {
    const body = await request.json();
    const events = validateEvents(body);
    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const { data, error } = await admin.rpc('ingest_event_batch', {
      raw_api_key: apiKey,
      event_batch: events,
    });

    if (error) {
      const quotaExceeded = error.message.includes('event limit');
      const invalidKey = error.message.includes('invalid API key');
      return json(
        { error: error.message },
        quotaExceeded ? 429 : invalidKey ? 401 : 400,
      );
    }

    return json(data, 202);
  } catch (error) {
    return json(
      { error: error instanceof Error ? error.message : 'Invalid request.' },
      400,
    );
  }
});
