import * as Sentry from '@sentry/react';
import posthog from 'posthog-js';
import type { User } from '@supabase/supabase-js';

const sentryDsn = import.meta.env.VITE_SENTRY_DSN?.trim();
const sentryEnvironment = import.meta.env.VITE_SENTRY_ENVIRONMENT?.trim() || import.meta.env.MODE;
const posthogKey = import.meta.env.VITE_POSTHOG_PROJECT_TOKEN?.trim();
const posthogHost = import.meta.env.VITE_POSTHOG_HOST?.trim() || 'https://us.i.posthog.com';

function parseRate(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 1 ? parsed : fallback;
}

export const isSentryConfigured = Boolean(sentryDsn);
export const isPostHogConfigured = Boolean(posthogKey);
export const posthogClient = posthog;

if (isSentryConfigured) {
  Sentry.init({
    dsn: sentryDsn,
    environment: sentryEnvironment,
    integrations: [
      Sentry.browserTracingIntegration(),
      Sentry.replayIntegration(),
    ],
    tracesSampleRate: parseRate(import.meta.env.VITE_SENTRY_TRACES_SAMPLE_RATE, 0.1),
    replaysSessionSampleRate: parseRate(import.meta.env.VITE_SENTRY_REPLAY_SAMPLE_RATE, 0),
    replaysOnErrorSampleRate: parseRate(import.meta.env.VITE_SENTRY_REPLAY_ON_ERROR_SAMPLE_RATE, 1),
  });
}

if (isPostHogConfigured) {
  posthog.init(posthogKey, {
    api_host: posthogHost,
    defaults: '2026-05-30',
    capture_pageview: false,
  });
}

export function identifyTelemetryUser(user: User | null) {
  if (!user) {
    Sentry.setUser(null);
    if (isPostHogConfigured) posthog.reset();
    return;
  }

  const email = user.email || undefined;
  const name = user.user_metadata?.full_name || user.user_metadata?.name || undefined;

  Sentry.setUser({ id: user.id, email, username: name });
  if (isPostHogConfigured) {
    posthog.identify(user.id, { email, name });
  }
}

export function captureProductEvent(name: string, properties: Record<string, unknown> = {}) {
  if (isPostHogConfigured) {
    posthog.capture(name, properties);
  }
}

export function captureException(error: unknown, context: Record<string, unknown> = {}) {
  if (isSentryConfigured) {
    Sentry.captureException(error, { extra: context });
  }
}
