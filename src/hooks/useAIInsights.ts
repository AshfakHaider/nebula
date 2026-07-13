import { useCallback, useEffect, useState } from 'react';
import { isDemoMode, supabase } from '../lib/supabase';

export interface Anomaly {
  id: string;
  metric: string;
  observed_value: number;
  expected_value: number;
  z_score: number;
  severity: 'low' | 'medium' | 'high';
  status: 'open' | 'acknowledged' | 'resolved';
  period_end: string;
}

export interface OptimizationAction {
  id: string;
  action_type: 'declare_winner' | 'pause_experiment' | 'investigate_anomaly';
  rationale: string;
  estimated_impact: number | null;
  status: 'pending' | 'approved' | 'rejected' | 'applied' | 'failed';
  payload: Record<string, unknown>;
  created_at: string;
}

export function useAIInsights(projectId: string | null) {
  const [anomalies, setAnomalies] = useState<Anomaly[]>([]);
  const [actions, setActions] = useState<OptimizationAction[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    if (!projectId || isDemoMode) return;
    setLoading(true);
    const [anomalyResult, actionResult] = await Promise.all([
      supabase
        .from('anomalies')
        .select('id, metric, observed_value, expected_value, z_score, severity, status, period_end')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false })
        .limit(10),
      supabase
        .from('optimization_actions')
        .select('id, action_type, rationale, estimated_impact, status, payload, created_at')
        .eq('project_id', projectId)
        .eq('status', 'pending')
        .order('created_at', { ascending: false })
        .limit(10),
    ]);
    setAnomalies((anomalyResult.data || []) as Anomaly[]);
    setActions((actionResult.data || []) as OptimizationAction[]);
    setError(anomalyResult.error?.message || actionResult.error?.message || '');
    setLoading(false);
  }, [projectId]);

  useEffect(() => {
    void Promise.resolve().then(refresh);
  }, [refresh]);

  useEffect(() => {
    if (!projectId || isDemoMode) return;

    const channel = supabase
      .channel(`ai-insights-${projectId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'anomalies', filter: `project_id=eq.${projectId}` },
        () => void refresh(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'optimization_actions', filter: `project_id=eq.${projectId}` },
        () => void refresh(),
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [projectId, refresh]);

  async function analyze() {
    if (!projectId) throw new Error('Select a project first.');
    const { data, error: analysisError } = await supabase.functions.invoke('analyze-project', {
      body: { project_id: projectId },
    });
    if (analysisError) throw analysisError;
    await refresh();
    return data as { anomalies_detected: number; recommendations_created: number };
  }

  async function approve(actionId: string) {
    const { error: approvalError } = await supabase.rpc('approve_optimization_action', {
      target_action: actionId,
    });
    if (approvalError) throw approvalError;
    await refresh();
  }

  async function dismiss(actionId: string) {
    const { error: dismissError } = await supabase
      .from('optimization_actions')
      .update({ status: 'rejected' })
      .eq('id', actionId);
    if (dismissError) throw dismissError;
    await refresh();
  }

  return { anomalies, actions, loading, error, analyze, approve, dismiss, refresh };
}
