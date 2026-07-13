import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { isDemoMode, supabase } from '../lib/supabase';

export interface EmailPreferences {
  workspace_id: string;
  user_id: string;
  weekly_reports_enabled: boolean;
  anomaly_alerts_enabled: boolean;
  billing_alerts_enabled: boolean;
}

const defaultPreferences = {
  weekly_reports_enabled: true,
  anomaly_alerts_enabled: true,
  billing_alerts_enabled: true,
};

export function useEmailPreferences(workspaceId: string | null) {
  const { user } = useAuth();
  const [preferences, setPreferences] = useState<EmailPreferences | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    if (!workspaceId || !user || isDemoMode) return;
    setLoading(true);
    setError('');

    const { data, error: queryError } = await supabase
      .from('email_preferences')
      .select('workspace_id, user_id, weekly_reports_enabled, anomaly_alerts_enabled, billing_alerts_enabled')
      .eq('workspace_id', workspaceId)
      .eq('user_id', user.id)
      .maybeSingle();

    if (queryError) {
      setError(queryError.message);
      setLoading(false);
      return;
    }

    if (data) {
      setPreferences(data as EmailPreferences);
      setLoading(false);
      return;
    }

    const { data: inserted, error: insertError } = await supabase
      .from('email_preferences')
      .upsert({
        workspace_id: workspaceId,
        user_id: user.id,
        ...defaultPreferences,
      })
      .select('workspace_id, user_id, weekly_reports_enabled, anomaly_alerts_enabled, billing_alerts_enabled')
      .single();

    setPreferences((inserted || null) as EmailPreferences | null);
    setError(insertError?.message || '');
    setLoading(false);
  }, [user, workspaceId]);

  useEffect(() => {
    void Promise.resolve().then(refresh);
  }, [refresh]);

  const save = useCallback(async (patch: Partial<Omit<EmailPreferences, 'workspace_id' | 'user_id'>>) => {
    if (!workspaceId || !user) throw new Error('No workspace selected.');
    const next = {
      workspace_id: workspaceId,
      user_id: user.id,
      ...defaultPreferences,
      ...preferences,
      ...patch,
    };

    setPreferences(next);
    const { error: updateError } = await supabase
      .from('email_preferences')
      .upsert(next)
      .select('workspace_id')
      .single();
    if (updateError) {
      await refresh();
      throw updateError;
    }
  }, [preferences, refresh, user, workspaceId]);

  return { preferences, loading, error, save, refresh };
}
