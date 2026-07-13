import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

export default function AuthCallback() {
  const { session, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading) navigate(session ? '/dashboard' : '/login', { replace: true });
  }, [loading, navigate, session]);

  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center text-text-secondary">
      Completing sign in…
    </div>
  );
}
