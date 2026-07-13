import { useState } from 'react';
import { motion } from 'framer-motion';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, ArrowLeft, Sparkles } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export default function Login() {
  const [isSignUp, setIsSignUp] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [resetMode, setResetMode] = useState(false);
  const auth = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setNotice('');
    try {
      if (resetMode) {
        await auth.requestPasswordReset(email);
        setNotice('Check your email for a secure password reset link.');
        return;
      }
      if (isSignUp) {
        const confirmationRequired = await auth.signUp(email, password, name);
        if (confirmationRequired) {
          setNotice('Account created. Check your email to verify your address.');
          return;
        }
      } else {
        await auth.signIn(email, password);
      }
      const query = new URLSearchParams(location.search);
      const requestedPlan = query.get('plan');
      const checkoutQuery = requestedPlan
        ? `?plan=${encodeURIComponent(requestedPlan)}&interval=${query.get('interval') === 'month' ? 'month' : 'year'}`
        : '';
      const destination =
        (location.state as { from?: string } | null)?.from || `/dashboard${checkoutQuery}`;
      navigate(destination, { replace: true });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleOAuth = async (provider: 'google' | 'github') => {
    setLoading(true);
    setError('');
    try {
      await auth.signInWithOAuth(provider);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'OAuth sign in failed.');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas flex">
      {/* Left side - visual */}
      <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden items-center justify-center">
        <div className="absolute inset-0 bg-gradient-to-br from-neon/5 via-transparent to-cyan/5" />
        <div
          className="absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage: `linear-gradient(rgba(255,255,255,0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.1) 1px, transparent 1px)`,
            backgroundSize: '40px 40px',
          }}
        />
        <div className="relative z-10 max-w-md px-12">
          <Link to="/" className="font-display font-bold text-3xl text-text-primary mb-8 block">
            NEBULA
          </Link>
          <h2 className="font-display text-4xl font-medium text-text-primary mb-6 leading-tight">
            Turn data into
            <br />
            <span className="text-gradient">decisions.</span>
          </h2>
          <p className="text-text-secondary text-lg leading-relaxed mb-10">
            Join 2,000+ teams using Nebula to predict revenue, optimize conversions, and grow faster.
          </p>

          <div className="space-y-4">
            {[
              { stat: '94%', label: 'Prediction accuracy' },
              { stat: '23%', label: 'Average revenue lift' },
              { stat: '<3s', label: 'Anomaly detection' },
            ].map((item) => (
              <div key={item.label} className="flex items-center gap-4">
                <span className="font-display text-2xl font-bold text-neon w-16">{item.stat}</span>
                <span className="text-text-secondary">{item.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right side - form */}
      <div className="flex-1 flex items-center justify-center px-6 py-12">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="w-full max-w-md"
        >
          {/* Mobile logo */}
          <Link to="/" className="lg:hidden font-display font-bold text-2xl text-text-primary mb-8 block">
            NEBULA
          </Link>

          <div className="mb-8">
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-text-secondary hover:text-text-primary text-sm mb-6 transition-colors"
            >
              <ArrowLeft size={16} />
              Back to home
            </Link>
            <h1 className="font-display text-3xl text-text-primary mb-2">
              {resetMode ? 'Reset your password' : isSignUp ? 'Create your account' : 'Welcome back'}
            </h1>
            <p className="text-text-secondary">
              {resetMode
                ? 'We will email you a secure reset link.'
                : isSignUp
                ? 'Start your 14-day free trial today.'
                : 'Sign in to access your analytics dashboard.'}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {isSignUp && !resetMode && (
              <div>
                <label className="block text-sm text-text-secondary mb-2">Full Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="John Doe"
                  className="w-full bg-surface border border-border-subtle rounded-lg px-4 py-3 text-text-primary placeholder:text-text-secondary/50 focus:outline-none focus:border-neon/50 focus:ring-1 focus:ring-neon/50 transition-all"
                  required
                />
              </div>
            )}

            <div>
              <label className="block text-sm text-text-secondary mb-2">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full bg-surface border border-border-subtle rounded-lg px-4 py-3 text-text-primary placeholder:text-text-secondary/50 focus:outline-none focus:border-neon/50 focus:ring-1 focus:ring-neon/50 transition-all"
                required
              />
            </div>

            {!resetMode && <div>
              <label className="block text-sm text-text-secondary mb-2">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 8 characters"
                  className="w-full bg-surface border border-border-subtle rounded-lg px-4 py-3 pr-12 text-text-primary placeholder:text-text-secondary/50 focus:outline-none focus:border-neon/50 focus:ring-1 focus:ring-neon/50 transition-all"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-text-secondary hover:text-text-primary"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>}

            {!isSignUp && !resetMode && (
              <div className="flex justify-end">
                <button type="button" onClick={() => setResetMode(true)} className="text-sm text-neon hover:underline">
                  Forgot password?
                </button>
              </div>
            )}

            {error && <p role="alert" className="text-sm text-magenta">{error}</p>}
            {notice && <p role="status" className="text-sm text-neon">{notice}</p>}
            {!auth.configured && (
              <p className="text-xs text-text-secondary">
                Backend setup required: copy <code>.env.example</code> to <code>.env</code> and add your Supabase project values.
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-neon text-canvas font-semibold py-3 rounded-lg hover:scale-[0.98] hover:saturate-75 transition-all duration-300 flex items-center justify-center gap-2"
            >
              <Sparkles size={18} />
              {loading ? 'Please wait…' : resetMode ? 'Send Reset Link' : isSignUp ? 'Create Account' : 'Sign In'}
            </button>
            {resetMode && (
              <button type="button" onClick={() => setResetMode(false)} className="w-full text-sm text-text-secondary hover:text-neon">
                Back to sign in
              </button>
            )}
          </form>

          {!resetMode && <><div className="mt-6 relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-border-subtle" />
            </div>
            <div className="relative flex justify-center text-sm">
              <span className="px-4 bg-canvas text-text-secondary">or continue with</span>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3">
            <button type="button" disabled={loading} onClick={() => void handleOAuth('google')} className="flex items-center justify-center gap-2 glass border border-border-subtle rounded-lg px-4 py-3 text-text-secondary hover:text-text-primary hover:bg-white/5 transition-all">
              <svg className="w-5 h-5" viewBox="0 0 24 24">
                <path
                  fill="currentColor"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
                />
                <path
                  fill="currentColor"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="currentColor"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="currentColor"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              Google
            </button>
            <button type="button" disabled={loading} onClick={() => void handleOAuth('github')} className="flex items-center justify-center gap-2 glass border border-border-subtle rounded-lg px-4 py-3 text-text-secondary hover:text-text-primary hover:bg-white/5 transition-all">
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z" />
              </svg>
              GitHub
            </button>
          </div></>}

          {!resetMode && <p className="mt-8 text-center text-text-secondary text-sm">
            {isSignUp ? 'Already have an account?' : "Don't have an account?"}{' '}
            <button
              onClick={() => setIsSignUp(!isSignUp)}
              className="text-neon hover:underline font-medium"
            >
              {isSignUp ? 'Sign in' : 'Sign up'}
            </button>
          </p>}
        </motion.div>
      </div>
    </div>
  );
}
