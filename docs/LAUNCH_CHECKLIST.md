# Nebula launch checklist

Use this file as the final production handoff list. Do not paste secret values
into chat, tickets, or commits.

## 1. Supabase

- Create/link the Supabase project.
- Add production redirect URLs:
  - `https://YOUR_DOMAIN/auth/callback`
  - `https://YOUR_DOMAIN/reset-password`
- Push migrations:
  - `npx supabase link --project-ref YOUR_PROJECT_REF`
  - `npx supabase db push`
- Deploy functions:
  - `ingest-events --no-verify-jwt`
  - `nebula-ai`
  - `analyze-project`
  - `create-checkout-session`
  - `create-portal-session`
  - `stripe-webhook --no-verify-jwt`
  - `report-usage --no-verify-jwt`
  - `weekly-report --no-verify-jwt`
  - `send-email`

## 2. Required secrets

Set these in Supabase Edge Function secrets:

- `SUPABASE_SERVICE_ROLE_KEY`
- `OPENAI_API_KEY`
- `OPENAI_MODEL`
- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`
- `STRIPE_PRICE_STARTER_MONTHLY`
- `STRIPE_PRICE_STARTER_ANNUAL`
- `STRIPE_PRICE_GROWTH_MONTHLY`
- `STRIPE_PRICE_GROWTH_ANNUAL`
- `STRIPE_EVENT_METER_NAME`
- `CRON_SECRET`
- `APP_URL`
- `RESEND_API_KEY`
- `RESEND_FROM`

Set these in Vercel:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `VITE_APP_URL=https://nebula-delta-blush.vercel.app`
- `VITE_DEMO_MODE=false`
- `VITE_SENTRY_DSN`
- `VITE_SENTRY_ENVIRONMENT=production`
- `VITE_POSTHOG_PROJECT_TOKEN`
- `VITE_POSTHOG_HOST`

## 3. Stripe

- Create Starter and Growth monthly/annual Prices.
- Create the metered usage meter matching `STRIPE_EVENT_METER_NAME`.
- Enable Customer Portal.
- Add webhook endpoint:
  - `https://YOUR_PROJECT.supabase.co/functions/v1/stripe-webhook`
- Subscribe to:
  - `checkout.session.completed`
  - `customer.subscription.created`
  - `customer.subscription.updated`
  - `customer.subscription.deleted`

## 4. Resend

- Verify the sending domain.
- Set `RESEND_FROM` to a verified address, e.g. `Nebula <reports@yourdomain.com>`.
- Schedule `weekly-report` weekly with header `x-cron-secret: CRON_SECRET`.

## 5. Final checks

- `npm run build`
- Apply migrations in a staging Supabase project first.
- Sign up a real user and verify workspace/project provisioning.
- Create one API key and ingest a test event.
- Ask Nebula AI one question.
- Start a Stripe test checkout and confirm webhook upgrades the workspace.
- Send one weekly-report dry run before enabling the cron.
