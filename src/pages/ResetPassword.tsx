import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

export default function ResetPassword() {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const { updatePassword } = useAuth();
  const navigate = useNavigate();

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await updatePassword(password);
      navigate('/dashboard', { replace: true });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update password.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center px-6">
      <form onSubmit={handleSubmit} className="glass w-full max-w-md rounded-2xl border border-border-subtle p-8 space-y-5">
        <div>
          <p className="font-display text-2xl text-text-primary">Choose a new password</p>
          <p className="text-sm text-text-secondary mt-2">Use at least eight characters.</p>
        </div>
        <input
          type="password"
          minLength={8}
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="w-full bg-surface border border-border-subtle rounded-lg px-4 py-3 text-text-primary focus:outline-none focus:border-neon/50"
        />
        {error && <p role="alert" className="text-sm text-magenta">{error}</p>}
        <button disabled={saving} className="w-full bg-neon text-canvas font-semibold py-3 rounded-lg disabled:opacity-50">
          {saving ? 'Saving…' : 'Update password'}
        </button>
        <Link to="/login" className="block text-center text-sm text-text-secondary hover:text-neon">Back to sign in</Link>
      </form>
    </div>
  );
}
