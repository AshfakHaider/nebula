import { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { isDemoMode, supabase } from '../lib/supabase';

export interface WorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  plan: 'free' | 'starter' | 'growth' | 'enterprise';
  role: 'admin' | 'analyst' | 'viewer';
}

export interface ProjectSummary {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  currency: string;
}

const demoWorkspace: WorkspaceSummary = {
  id: 'demo-workspace',
  name: 'Demo Workspace',
  slug: 'demo',
  plan: 'enterprise',
  role: 'admin',
};

const demoProjects: ProjectSummary[] = [
  { id: 'demo-saas', name: 'SaaS Platform', slug: 'saas-platform', timezone: 'UTC', currency: 'USD' },
  { id: 'demo-mobile', name: 'Mobile App', slug: 'mobile-app', timezone: 'UTC', currency: 'USD' },
  { id: 'demo-commerce', name: 'E-commerce', slug: 'e-commerce', timezone: 'UTC', currency: 'USD' },
];

export function useWorkspace() {
  const { user } = useAuth();
  const [workspace, setWorkspace] = useState<WorkspaceSummary | null>(
    isDemoMode ? demoWorkspace : null,
  );
  const [projects, setProjects] = useState<ProjectSummary[]>(
    isDemoMode ? demoProjects : [],
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user || isDemoMode) {
      return;
    }

    let active = true;
    async function loadWorkspace() {
      setLoading(true);
      setError('');

      const { data: membership, error: membershipError } = await supabase
        .from('workspace_members')
        .select('workspace_id, role, workspaces(id, name, slug, plan)')
        .eq('user_id', user!.id)
        .limit(1)
        .maybeSingle();

      if (membershipError) {
        if (active) setError(membershipError.message);
        if (active) setLoading(false);
        return;
      }

      const workspaceRecord = membership?.workspaces as unknown as {
        id: string;
        name: string;
        slug: string;
        plan: WorkspaceSummary['plan'];
      } | null;

      if (!workspaceRecord) {
        if (active) setError('No workspace membership was found for this account.');
        if (active) setLoading(false);
        return;
      }

      const { data: projectRows, error: projectError } = await supabase
        .from('projects')
        .select('id, name, slug, timezone, currency')
        .eq('workspace_id', workspaceRecord.id)
        .order('created_at');

      if (!active) return;
      if (projectError) setError(projectError.message);
      setWorkspace({
        ...workspaceRecord,
        role: (membership?.role || 'viewer') as WorkspaceSummary['role'],
      });
      setProjects((projectRows || []) as ProjectSummary[]);
      setLoading(false);
    }

    void Promise.resolve().then(loadWorkspace);
    return () => {
      active = false;
    };
  }, [user]);

  return { workspace, projects, loading, error };
}
