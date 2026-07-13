import { useCallback, useEffect, useMemo, useState } from 'react';
import { isDemoMode, supabase } from '../lib/supabase';
import { useStore } from '../store/useStore';
import { useWorkspace } from './useWorkspace';

interface DashboardTotals {
  events: number;
  users: number;
  purchases: number;
  revenue: number;
}

export interface MetricSeriesPoint {
  date: string;
  events: number;
  users: number;
  revenue: number;
}

export interface FunnelMetric {
  stage: string;
  count: number;
}

export interface ChannelMetric {
  name: string;
  value: number;
}

export interface DashboardMetrics {
  totals: DashboardTotals;
  series: MetricSeriesPoint[];
  funnel: FunnelMetric[];
  channels: ChannelMetric[];
}

const emptyMetrics: DashboardMetrics = {
  totals: { events: 0, users: 0, purchases: 0, revenue: 0 },
  series: [],
  funnel: [],
  channels: [],
};

const rangeDays: Record<string, number> = { '7d': 7, '30d': 30, '90d': 90 };

export function useDashboardMetrics() {
  const selectedProjectId = useStore((state) => state.selectedProjectId);
  const selectedDateRange = useStore((state) => state.selectedDateRange);
  const { projects } = useWorkspace();
  const projectId = selectedProjectId || projects[0]?.id || null;
  const [metrics, setMetrics] = useState<DashboardMetrics>(emptyMetrics);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const dates = useMemo(() => {
    const end = new Date();
    const start = new Date(end);
    start.setUTCDate(start.getUTCDate() - (rangeDays[selectedDateRange] || 7));
    return { start: start.toISOString(), end: end.toISOString() };
  }, [selectedDateRange]);

  const refresh = useCallback(async () => {
    if (!projectId || isDemoMode) return;
    setLoading(true);
    setError('');
    const { data, error: queryError } = await supabase.rpc('get_dashboard_metrics', {
      target_project: projectId,
      range_start: dates.start,
      range_end: dates.end,
    });
    if (queryError) {
      setError(queryError.message);
    } else {
      setMetrics((data || emptyMetrics) as DashboardMetrics);
    }
    setLoading(false);
  }, [dates.end, dates.start, projectId]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(async () => {
      await refresh();
      if (!active) return;
    });
    return () => {
      active = false;
    };
  }, [refresh]);

  useEffect(() => {
    if (!projectId || isDemoMode) return;
    const channel = supabase
      .channel(`dashboard-metrics-${projectId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'events', filter: `project_id=eq.${projectId}` },
        () => void refresh(),
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [projectId, refresh]);

  return { metrics, loading, error, projectId, refresh };
}
