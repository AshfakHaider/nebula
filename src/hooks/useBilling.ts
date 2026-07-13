import { useCallback, useEffect, useState } from 'react';
import { isDemoMode, supabase } from '../lib/supabase';

export interface BillingOverview {
  workspace: {
    id: string;
    name: string;
    plan: 'free' | 'starter' | 'growth' | 'enterprise';
    event_limit: number;
  };
  subscription: {
    stripe_customer_id?: string;
    status?: string;
    billing_interval?: 'month' | 'year';
    current_period_end?: string;
    cancel_at_period_end?: boolean;
  };
  entitlements: {
    event_limit: number;
    ai_request_limit: number;
    project_limit: number | null;
    member_limit: number | null;
    data_source_limit: number | null;
    sql_lab_enabled: boolean;
    anomaly_detection_enabled: boolean;
    auto_optimization_enabled: boolean;
  };
  usage: { events: number; ai_requests: number };
}

export function useBilling(workspaceId: string | null) {
  const [overview, setOverview] = useState<BillingOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    if (!workspaceId || isDemoMode) return;
    setLoading(true);
    const { data, error: billingError } = await supabase.rpc('get_billing_overview', {
      target_workspace: workspaceId,
    });
    setOverview((data || null) as BillingOverview | null);
    setError(billingError?.message || '');
    setLoading(false);
  }, [workspaceId]);

  useEffect(() => {
    void Promise.resolve().then(refresh);
  }, [refresh]);

  const checkout = useCallback(async (plan: 'starter' | 'growth', interval: 'month' | 'year') => {
    if (!workspaceId) throw new Error('No workspace selected.');
    const { data, error: checkoutError } = await supabase.functions.invoke(
      'create-checkout-session',
      { body: { workspace_id: workspaceId, plan, interval } },
    );
    if (checkoutError) throw checkoutError;
    if (!data?.url) throw new Error('Stripe did not return a checkout URL.');
    window.location.assign(data.url);
  }, [workspaceId]);

  const openPortal = useCallback(async () => {
    if (!workspaceId) throw new Error('No workspace selected.');
    const { data, error: portalError } = await supabase.functions.invoke(
      'create-portal-session',
      { body: { workspace_id: workspaceId } },
    );
    if (portalError) throw portalError;
    if (!data?.url) throw new Error('Stripe did not return a portal URL.');
    window.location.assign(data.url);
  }, [workspaceId]);

  return { overview, loading, error, checkout, openPortal, refresh };
}
