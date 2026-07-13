# Nebula Supabase backend

1. Create a Supabase project.
2. Copy `.env.example` to `.env` and add the project URL and publishable key.
3. Install the Supabase CLI and link the project:
   `npx supabase login`
   `npx supabase link --project-ref YOUR_PROJECT_REF`
4. Apply migrations with `npx supabase db push`.
5. Enable Google and GitHub providers in Supabase Auth and add:
   - `http://localhost:3000/auth/callback`
   - your production `/auth/callback` URL
   to the redirect allow list.

The migration provisions a profile, workspace, admin membership, starter project,
and free subscription row whenever a verified auth user is created. Every exposed
table has Row Level Security enabled.

## Event ingestion

Deploy the ingestion function:

`npx supabase functions deploy ingest-events --no-verify-jwt`

Generate a project key from **Dashboard → API & Sources**. Send events with:

```bash
curl -X POST 'https://YOUR_PROJECT.supabase.co/functions/v1/ingest-events' \
  -H 'Authorization: Bearer neb_live_YOUR_KEY' \
  -H 'Content-Type: application/json' \
  -d '{"events":[{"event_name":"signup","external_id":"evt_123","user_key":"user_42","properties":{"channel":"Organic"}}]}'
```

Requests accept 1–100 events. Duplicate `external_id` values are ignored and
monthly workspace quotas are enforced transactionally. CSV imports support up
to 1,000 rows with `event_name` and optional `external_id`, `user_key`,
`occurred_at`, `channel`, `revenue`, and `properties_json` columns.

## Nebula AI and automated analysis

Set the server-only OpenAI secret and deploy the Phase 3 functions:

```bash
npx supabase secrets set OPENAI_API_KEY=YOUR_KEY OPENAI_MODEL=gpt-5.5
npx supabase functions deploy nebula-ai
npx supabase functions deploy analyze-project
```

`nebula-ai` uses tenant-authorized aggregate context, structured Responses API
output, and does not expose arbitrary SQL execution. Conversations are private
to their user and AI usage limits are enforced by workspace plan.

`analyze-project` runs Z-score anomaly detection and evaluates running
experiments with a two-proportion significance test. Recommendations are stored
as pending actions and require an Admin or Analyst to approve them before an
experiment is changed.

## Stripe billing

Create monthly and annual Stripe Prices for Starter and Growth, then configure
the matching secrets from `.env.example`. Deploy the billing functions:

```bash
npx supabase secrets set \
  STRIPE_SECRET_KEY=sk_live_... \
  STRIPE_WEBHOOK_SECRET=whsec_... \
  STRIPE_PRICE_STARTER_MONTHLY=price_... \
  STRIPE_PRICE_STARTER_ANNUAL=price_... \
  STRIPE_PRICE_GROWTH_MONTHLY=price_... \
  STRIPE_PRICE_GROWTH_ANNUAL=price_... \
  APP_URL=https://your-domain.com

npx supabase functions deploy create-checkout-session
npx supabase functions deploy create-portal-session
npx supabase functions deploy stripe-webhook --no-verify-jwt
npx supabase functions deploy report-usage --no-verify-jwt
```

Configure the Stripe webhook URL as:

`https://YOUR_PROJECT.supabase.co/functions/v1/stripe-webhook`

Subscribe it to `checkout.session.completed`,
`customer.subscription.created`, `customer.subscription.updated`, and
`customer.subscription.deleted`. Plan access is updated only by signature-
verified, idempotently processed webhook events.

For usage billing, create a Stripe meter whose event name matches
`STRIPE_EVENT_METER_NAME`. Invoke `report-usage` daily from a trusted scheduler
with `x-cron-secret`; daily workspace usage reports are idempotent.

## Launch operations

Deploy the Phase 5 functions and configure email/cron secrets:

```bash
npx supabase secrets set \
  RESEND_API_KEY=re_... \
  RESEND_FROM="Nebula <reports@yourdomain.com>" \
  CRON_SECRET=your-random-cron-secret

npx supabase functions deploy weekly-report --no-verify-jwt
npx supabase functions deploy send-email
```

`weekly-report` is intended for a trusted scheduler. Call it weekly with:

```bash
curl -X POST 'https://YOUR_PROJECT.supabase.co/functions/v1/weekly-report' \
  -H "x-cron-secret: YOUR_CRON_SECRET" \
  -H 'Content-Type: application/json' \
  -d '{"dry_run":false}'
```

Users can manage report, anomaly, and billing email preferences from
**Dashboard → Settings**. Sent weekly reports are logged in `weekly_reports`.

Frontend launch telemetry is optional but ready:

- `VITE_SENTRY_DSN` enables Sentry error capture, tracing, and error replay.
- `VITE_POSTHOG_PROJECT_TOKEN` enables pageviews, identity linking, and product events.
