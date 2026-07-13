import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

export interface ProjectApiKey {
  id: string;
  name: string;
  key_prefix: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
}

export function useProjectApiKeys(projectId: string | null) {
  const [keys, setKeys] = useState<ProjectApiKey[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    if (!projectId || projectId.startsWith('demo-')) return;
    setLoading(true);
    const { data, error: queryError } = await supabase
      .from('project_api_keys')
      .select('id, name, key_prefix, created_at, last_used_at, revoked_at')
      .eq('project_id', projectId)
      .order('created_at', { ascending: false });
    setKeys((data || []) as ProjectApiKey[]);
    setError(queryError?.message || '');
    setLoading(false);
  }, [projectId]);

  useEffect(() => {
    void Promise.resolve().then(refresh);
  }, [refresh]);

  async function create(name: string) {
    if (!projectId) throw new Error('Select a project first.');
    const { data, error: createError } = await supabase.rpc('create_project_api_key', {
      target_project: projectId,
      key_name: name,
    });
    if (createError) throw createError;
    await refresh();
    return (data as Array<{ api_key: string }> | null)?.[0]?.api_key || '';
  }

  async function revoke(keyId: string) {
    const { error: revokeError } = await supabase.rpc('revoke_project_api_key', {
      target_key: keyId,
    });
    if (revokeError) throw revokeError;
    await refresh();
  }

  return { keys, loading, error, create, revoke, refresh };
}
