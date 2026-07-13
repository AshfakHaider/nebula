# Nebula Analytics

Premium analytics SaaS built with React, Vite, Supabase, OpenAI, Stripe,
Resend, Sentry, and PostHog.

## What is included

- Marketing landing page with cinematic WebGL visuals.
- Protected dashboard with live metrics, event ingestion, CSV import, exports,
  AI insights, billing, and settings.
- Supabase backend with auth, workspaces, projects, events, API keys, RLS,
  AI tables, billing tables, email preferences, and report logs.
- Edge Functions for ingestion, AI chat, anomaly analysis, Stripe checkout,
  Stripe portal, Stripe webhooks, usage reporting, weekly emails, and test email
  sending.
- Launch scaffolding for Vercel, GitHub Actions, Sentry, PostHog, and Resend.

## Local development

```bash
pnpm install
cp .env.example .env
npm run dev
```

For a fully live app, fill the Supabase browser variables in `.env`:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `VITE_APP_URL`

Use `VITE_DEMO_MODE=true` only for frontend demos without a backend.

## Production deployment

1. Follow [supabase/README.md](./supabase/README.md) to push migrations and
   deploy Edge Functions.
2. Add Vercel environment variables from `.env.example`.
3. Configure Stripe webhooks and Resend domain authentication.
4. Run the checks in [docs/LAUNCH_CHECKLIST.md](./docs/LAUNCH_CHECKLIST.md).

## Verification

```bash
npm run build
```

The GitHub Actions workflow also applies all migrations to Postgres and runs the
AI, billing, and launch-operations smoke tests.
