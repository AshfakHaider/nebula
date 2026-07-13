import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { PostHogProvider } from '@posthog/react'
import * as Sentry from '@sentry/react'
import './lib/telemetry'
import './index.css'
import App from './App.tsx'
import { AuthProvider } from './contexts/AuthContext.tsx'
import { isPostHogConfigured, posthogClient } from './lib/telemetry.ts'
import { TelemetryRouteTracker } from './components/TelemetryRouteTracker.tsx'

const app = (
  <BrowserRouter>
    <AuthProvider>
      <TelemetryRouteTracker />
      <Sentry.ErrorBoundary fallback={<div className="min-h-screen bg-canvas flex items-center justify-center text-text-primary">Nebula hit a temporary error. Refresh to retry.</div>}>
        <App />
      </Sentry.ErrorBoundary>
    </AuthProvider>
  </BrowserRouter>
)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isPostHogConfigured ? <PostHogProvider client={posthogClient}>{app}</PostHogProvider> : app}
  </StrictMode>,
)
