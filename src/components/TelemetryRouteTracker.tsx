import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { captureProductEvent } from '../lib/telemetry';

export function TelemetryRouteTracker() {
  const location = useLocation();

  useEffect(() => {
    captureProductEvent('$pageview', {
      path: location.pathname,
      search: location.search,
      title: document.title,
    });
  }, [location.pathname, location.search]);

  return null;
}
