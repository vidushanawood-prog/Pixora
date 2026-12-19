import React, {useState} from 'react';
import {AlertCircle, X} from 'lucide-react';
import {useAuth} from '../context/AuthContext';
import {usePixora} from '../context/PixoraContext';

export const AuthModal: React.FC = () => {
  const {authModalOpen, setAuthModalOpen, showToast} = usePixora();
  const {signInWithGoogle, signInWithEmail, signUpWithEmail, authError, clearAuthError} = useAuth();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  if (!authModalOpen) return null;

  const close = () => {
    clearAuthError();
    setAuthModalOpen(false);
  };

  const handleGoogle = async () => {
    setBusy(true);
    const ok = await signInWithGoogle();
    setBusy(false);
    if (ok) {
      showToast('Signed in to PIXORA', 'success');
      close();
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const ok =
      mode === 'signin'
        ? await signInWithEmail(email, password)
        : await signUpWithEmail(email, password, displayName);
    setBusy(false);
    if (ok) {
      showToast(mode === 'signin' ? 'Welcome back!' : 'Account created!', 'success');
      close();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sign in to PIXORA"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      onClick={close}
    >
      <div
        className="w-full max-w-md rounded-3xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#13131C] p-6 md:p-8 shadow-2xl space-y-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#111318] dark:text-[#F4F5F8]">
              {mode === 'signin' ? 'Sign in to PIXORA' : 'Create your account'}
            </h2>
            <p className="mt-1 text-xs text-[#5A6072] dark:text-[#9CA3B8]">
              Sync collections, likes, and uploads across Web and Android.
            </p>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Close sign in dialog"
            className="p-1.5 rounded-lg text-[#6B7280] hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => void handleGoogle()}
          disabled={busy}
          className="w-full inline-flex items-center justify-center gap-3 rounded-xl border border-black/12 dark:border-white/15 bg-white dark:bg-[#1A1A26] hover:border-[#7C5CFF] px-4 py-3 text-sm font-semibold text-[#111318] dark:text-[#F4F5F8] transition-colors disabled:opacity-60"
        >
          <span className="w-4 h-4 rounded-full bg-gradient-to-tr from-[#3B82F6] via-[#7C5CFF] to-[#A78BFA]" />
          Continue with Google
        </button>

        <div className="flex items-center gap-3 text-xs text-[#6B7280] dark:text-[#8E95AA]">
          <span className="flex-1 h-px bg-black/[0.08] dark:bg-white/[0.1]" />
          <span>or use email</span>
          <span className="flex-1 h-px bg-black/[0.08] dark:bg-white/[0.1]" />
        </div>

        <form onSubmit={handleEmailSubmit} className="space-y-3.5">
          {mode === 'signup' && (
            <div>
              <label htmlFor="auth-display-name" className="block text-xs font-semibold mb-1">
                Display name
              </label>
              <input
                id="auth-display-name"
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Alex Rivera"
                className="w-full rounded-xl border border-black/12 dark:border-white/15 bg-transparent px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#7C5CFF]"
              />
            </div>
          )}
          <div>
            <label htmlFor="auth-email" className="block text-xs font-semibold mb-1">
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-black/12 dark:border-white/15 bg-transparent px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#7C5CFF]"
            />
          </div>
          <div>
            <label htmlFor="auth-password" className="block text-xs font-semibold mb-1">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="w-full rounded-xl border border-black/12 dark:border-white/15 bg-transparent px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#7C5CFF]"
            />
          </div>

          {authError && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-[#7C5CFF] hover:bg-[#6D4DF2] disabled:opacity-60 px-4 py-3 text-sm font-semibold text-white transition-colors"
          >
            {busy ? 'Please wait...' : mode === 'signin' ? 'Sign in' : 'Create account'}
          </button>
        </form>

        <p className="text-center text-xs text-[#6B7280] dark:text-[#8E95AA]">
          {mode === 'signin' ? 'New to PIXORA?' : 'Already have an account?'}{' '}
          <button
            type="button"
            onClick={() => {
              clearAuthError();
              setMode(mode === 'signin' ? 'signup' : 'signin');
            }}
            className="text-[#7C5CFF] dark:text-[#A78BFA] font-semibold hover:underline"
          >
            {mode === 'signin' ? 'Create account' : 'Sign in'}
          </button>
        </p>
      </div>
    </div>
  );
};
