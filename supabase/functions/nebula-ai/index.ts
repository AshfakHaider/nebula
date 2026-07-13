import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders, json } from '../_shared/http.ts';

interface ChatRequest {
  project_id?: string;
  message?: string;
  conversation_id?: string;
}

interface NebulaAnswer {
  answer: string;
  highlights: Array<{ label: string; value: string; sentiment: 'positive' | 'neutral' | 'negative' }>;
  suggested_actions: Array<{ label: string; action: 'open_funnels' | 'open_experiments' | 'open_sources' | 'none' }>;
}

const answerSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['answer', 'highlights', 'suggested_actions'],
  properties: {
    answer: { type: 'string' },
    highlights: {
      type: 'array',
      maxItems: 4,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['label', 'value', 'sentiment'],
        properties: {
          label: { type: 'string' },
          value: { type: 'string' },
          sentiment: { type: 'string', enum: ['positive', 'neutral', 'negative'] },
        },
      },
    },
    suggested_actions: {
      type: 'array',
      maxItems: 3,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['label', 'action'],
        properties: {
          label: { type: 'string' },
          action: {
            type: 'string',
            enum: ['open_funnels', 'open_experiments', 'open_sources', 'none'],
          },
        },
      },
    },
  },
};

function extractOutputText(payload: Record<string, unknown>) {
  const output = Array.isArray(payload.output) ? payload.output : [];
  for (const item of output) {
    if (!item || typeof item !== 'object') continue;
    const content = Array.isArray((item as { content?: unknown }).content)
      ? (item as { content: unknown[] }).content
      : [];
    for (const part of content) {
      if (
        part &&
        typeof part === 'object' &&
        (part as { type?: string }).type === 'output_text' &&
        typeof (part as { text?: unknown }).text === 'string'
      ) {
        return (part as { text: string }).text;
      }
    }
  }
  return '';
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const authorization = request.headers.get('Authorization');
  if (!authorization) return json({ error: 'Authentication required' }, 401);

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const openAiKey = Deno.env.get('OPENAI_API_KEY');
  if (!openAiKey) return json({ error: 'OpenAI is not configured' }, 503);

  const client = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: authData, error: authError } = await client.auth.getUser();
  if (authError || !authData.user) return json({ error: 'Invalid session' }, 401);

  try {
    const body = await request.json() as ChatRequest;
    const projectId = body.project_id?.trim();
    const message = body.message?.trim();
    if (!projectId || !message || message.length > 4000) {
      return json({ error: 'project_id and a message of 1–4,000 characters are required' }, 400);
    }

    const { data: remaining, error: usageError } = await client.rpc('consume_ai_request', {
      target_project: projectId,
    });
    if (usageError) {
      return json(
        { error: usageError.message },
        usageError.message.includes('limit') ? 429 : 403,
      );
    }

    const { data: context, error: contextError } = await client.rpc('get_nebula_ai_context', {
      target_project: projectId,
    });
    if (contextError) return json({ error: contextError.message }, 403);

    let conversationId = body.conversation_id;
    if (conversationId) {
      const { data: existing } = await client
        .from('ai_conversations')
        .select('id')
        .eq('id', conversationId)
        .eq('project_id', projectId)
        .maybeSingle();
      if (!existing) conversationId = undefined;
    }
    if (!conversationId) {
      const { data: conversation, error: conversationError } = await client
        .from('ai_conversations')
        .insert({
          project_id: projectId,
          user_id: authData.user.id,
          title: message.slice(0, 80),
        })
        .select('id')
        .single();
      if (conversationError) throw conversationError;
      conversationId = conversation.id;
    }

    const { error: userMessageError } = await client.from('ai_messages').insert({
      conversation_id: conversationId,
      role: 'user',
      content: message,
    });
    if (userMessageError) throw userMessageError;

    const openAiResponse = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${openAiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: Deno.env.get('OPENAI_MODEL') || 'gpt-5.5',
        store: false,
        reasoning: { effort: 'low' },
        text: {
          verbosity: 'low',
          format: {
            type: 'json_schema',
            name: 'nebula_analytics_answer',
            strict: true,
            schema: answerSchema,
          },
        },
        input: [
          {
            role: 'system',
            content:
              'You are Nebula AI, a concise analytics copilot. Use only the supplied tenant-authorized context. Never invent figures, claim causation from correlation, expose raw identifiers, or imply an action was executed. Clearly say when data is insufficient. Recommendations must be approval-gated.',
          },
          {
            role: 'user',
            content: `Question:\n${message}\n\nAuthorized analytics context:\n${JSON.stringify(context)}`,
          },
        ],
      }),
    });

    const responsePayload = await openAiResponse.json() as Record<string, unknown>;
    if (!openAiResponse.ok) {
      const apiError = responsePayload.error as { message?: string } | undefined;
      throw new Error(apiError?.message || 'OpenAI request failed');
    }

    const outputText = extractOutputText(responsePayload);
    if (!outputText) throw new Error('OpenAI returned no answer');
    const answer = JSON.parse(outputText) as NebulaAnswer;

    const { error: assistantMessageError } = await client.from('ai_messages').insert({
      conversation_id: conversationId,
      role: 'assistant',
      content: answer.answer,
      metadata: {
        highlights: answer.highlights,
        suggested_actions: answer.suggested_actions,
        response_id: responsePayload.id,
      },
    });
    if (assistantMessageError) throw assistantMessageError;

    await client
      .from('ai_conversations')
      .update({ updated_at: new Date().toISOString() })
      .eq('id', conversationId);

    return json({
      conversation_id: conversationId,
      ...answer,
      remaining_requests: remaining,
    });
  } catch (error) {
    return json(
      { error: error instanceof Error ? error.message : 'Unable to answer right now.' },
      500,
    );
  }
});
