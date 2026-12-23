import React, { useState } from 'react';
import { Eye, EyeOff, Lock, Mail, ArrowRight, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface AuthScreenProps {
  onContinueAsGuest: () => void;
}

function mapFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  const msg = err instanceof Error ? err.message : String(err);

  if (code === 'auth/operation-not-allowed') {
    return 'Email/Password sign-in is not yet enabled in Firebase Authentication Console (Authentication → Sign-in method). You can sign in immediately with Google below or enable Email/Password in Firebase Console.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Google sign-in popup was closed before finishing. Please try again.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Popup was blocked by the browser. Allow popups for this site and retry Google sign-in.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Invalid email address or password. Please verify your credentials or create a new account.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account already exists with this email. Switch to Sign In instead.';
  }
  if (code === 'auth/weak-password') {
    return 'Password must be at least 6 characters long.';
  }
  if (code === 'auth/invalid-email') {
    return 'Please enter a valid email address.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while reaching authentication servers. Check your connection and retry.';
  }
  return msg || 'Authentication failed. Please try again.';
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onContinueAsGuest }) => {
  const { signInWithGoogle, signInWithEmail, registerWithEmail } = useAuth();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setError(null);
    setGoogleSubmitting(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setGoogleSubmitting(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (mode === 'signup' && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'signup') {
        await registerWithEmail(trimmedEmail, password);
      } else {
        await signInWithEmail(trimmedEmail, password);
      }
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0D12] text-[#F1F5F9] flex flex-col justify-between">
      <header className="px-6 h-14 border-b border-[#232B38] bg-[#0D1117] flex items-center justify-between">
        <span className="font-display text-lg font-bold tracking-tight text-slate-100">
          TradeVision AI
        </span>
        <button
          type="button"
          onClick={onContinueAsGuest}
          data-testid="guest-preview-btn"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-400 hover:text-sky-300 transition-colors"
        >
          Preview Live Terminal
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-[#11161E] border border-[#232B38] rounded-lg p-6 sm:p-8 space-y-6">
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-bold text-slate-100 tracking-tight">
              {mode === 'signin' ? 'Sign in to TradeVision AI' : 'Create your trader account'}
            </h1>
            <p className="text-xs text-slate-400 leading-relaxed">
              Access real-time candlestick charting, technical indicator alignment, and AI trade
              decision summaries tailored to your preferred markets.
            </p>
          </div>

          {/* Real Google Sign-In */}
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={googleSubmitting || submitting}
            data-testid="google-signin-btn"
            className="w-full py-2.5 px-4 rounded-md bg-[#161C26] hover:bg-[#1E2634] border border-[#2C3647] text-sm font-medium text-slate-100 flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M12 5.04c1.94 0 3.51.68 4.6 1.72l3.43-3.43C17.95 1.38 15.22.25 12 .25 7.36.25 3.36 2.91 1.44 6.77l4 3.1C6.38 7.02 8.97 5.04 12 5.04z"
              />
              <path
                fill="#4285F4"
                d="M23.52 12.27c0-.85-.07-1.67-.22-2.46H12v4.66h6.46c-.28 1.5-1.13 2.77-2.4 3.62l3.88 3.01c2.27-2.09 3.58-5.17 3.58-8.83z"
              />
              <path
                fill="#FBBC05"
                d="M5.44 14.13A7.17 7.17 0 0 1 5.06 12c0-.74.13-1.46.38-2.13l-4-3.1A11.73 11.73 0 0 0 .25 12c0 1.9.45 3.7 1.19 5.23l4-3.1z"
              />
              <path
                fill="#34A853"
                d="M12 23.75c3.24 0 5.96-1.07 7.95-2.9l-3.88-3.01c-1.07.72-2.44 1.15-4.07 1.15-3.03 0-5.62-1.98-6.56-4.86l-4 3.1c1.92 3.86 5.92 6.52 10.56 6.52z"
              />
            </svg>
            {googleSubmitting ? 'Connecting to Google...' : 'Continue with Google'}
          </button>

          <div className="relative flex items-center">
            <div className="flex-1 border-t border-[#232B38]" />
            <span className="px-3 text-[11px] font-mono text-slate-500 uppercase">or email</span>
            <div className="flex-1 border-t border-[#232B38]" />
          </div>

          {/* Sign In / Create Account Mode Tabs */}
          <div
            role="tablist"
            aria-label="Authentication Mode"
            className="grid grid-cols-2 p-1 bg-[#0A0D12] border border-[#232B38] rounded-md"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              onClick={() => {
                setMode('signin');
                setError(null);
              }}
              className={`py-1.5 text-xs font-medium rounded transition-colors ${
                mode === 'signin'
                  ? 'bg-[#2563EB] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              onClick={() => {
                setMode('signup');
                setError(null);
              }}
              data-testid="switch-to-signup-tab"
              className={`py-1.5 text-xs font-medium rounded transition-colors ${
                mode === 'signup'
                  ? 'bg-[#2563EB] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Create Account
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-md text-xs text-rose-300 leading-relaxed"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleEmailSubmit} className="space-y-4">
            <div>
              <label htmlFor="auth-email" className="block text-xs font-medium text-slate-300 mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail
                  className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="trader@example.com"
                  className="w-full pl-9 pr-3 py-2 text-sm bg-[#0A0D12] border border-[#232B38] rounded-md text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#38BDF8]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-xs font-medium text-slate-300 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock
                  className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full pl-9 pr-10 py-2 text-sm bg-[#0A0D12] border border-[#232B38] rounded-md text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#38BDF8]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-1"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {mode === 'signup' && (
              <div>
                <label
                  htmlFor="auth-confirm-password"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Confirm Password
                </label>
                <div className="relative">
                  <Lock
                    className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full pl-9 pr-3 py-2 text-sm bg-[#0A0D12] border border-[#232B38] rounded-md text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#38BDF8]"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || googleSubmitting}
              data-testid="email-auth-submit-btn"
              className="w-full py-2.5 px-4 text-sm font-semibold rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-[#1E293B] disabled:text-slate-500 text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
            >
              {submitting
                ? mode === 'signup'
                  ? 'Creating Account...'
                  : 'Signing In...'
                : mode === 'signup'
                ? 'Create Account & Continue'
                : 'Sign In'}
            </button>
          </form>

          <div className="pt-2 border-t border-[#232B38] flex items-start gap-2 text-[11px] text-slate-400 leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              After sign-up, you will enter your trader profile (name, mobile number, and active
              markets) before launching the terminal.
            </span>
          </div>
        </div>
      </main>
    </div>
  );
};
