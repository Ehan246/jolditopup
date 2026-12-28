import { useState, type FormEvent } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { auth } from '../../firebase';
import { mapFirebaseAuthError, validateLoginForm } from '../../utils/authValidation';

interface AdminLoginViewProps {
  siteTitle?: string;
  verifyAdminAccess: (uid: string) => Promise<boolean>;
  signOutUser: () => Promise<void>;
  onVerifyingStart: () => void;
  onVerifyingEnd: () => void;
  onAdminSuccess: () => void;
  onAccessDenied: (attemptedEmail: string) => void;
  onBackToStore: () => void;
}

function mapAdminSignInError(error: unknown): string {
  const mapped = mapFirebaseAuthError(error);
  return mapped.replace(
    /,\s*or sign in with Google below\.?/i,
    '. Enable the Email/Password provider in Firebase Authentication.'
  );
}

export function AdminLoginView({
  siteTitle,
  verifyAdminAccess,
  signOutUser,
  onVerifyingStart,
  onVerifyingEnd,
  onAdminSuccess,
  onAccessDenied,
  onBackToStore,
}: AdminLoginViewProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const brandName = (siteTitle || 'JoldiTopUp').split(/[—|–]/)[0]?.trim() || 'JoldiTopUp';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const check = validateLoginForm(email, password);
    if (!check.valid) {
      setError(check.error ?? 'Please enter a valid admin email and password.');
      return;
    }

    setSubmitting(true);
    onVerifyingStart();

    try {
      const credential = await signInWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );
      const isAllowed = await verifyAdminAccess(credential.user.uid);
      if (!isAllowed) {
        await signOutUser();
        onAccessDenied(credential.user.email ?? email.trim());
        return;
      }
      onAdminSuccess();
    } catch (err) {
      onVerifyingEnd();
      setError(mapAdminSignInError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      aria-label="Admin sign in"
      className="relative w-full max-w-md mx-auto"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[34rem] h-[20rem] rounded-full bg-[var(--primary-color)]/20 blur-3xl" />
      </div>

      <div className="relative z-10 bg-[var(--card-bg-dark)]/95 border border-[var(--card-border-dark)] glass-modal-dark rounded-2xl shadow-2xl overflow-hidden">
        <div className="h-1 w-full theme-accent-bar" />

        <div className="p-6 sm:p-8 space-y-6">
          <div className="text-center space-y-2.5">
            <div className="w-12 h-12 rounded-xl bg-[var(--primary-color)]/20 border border-[var(--primary-border)]/40 text-[var(--primary-accent-light)] flex items-center justify-center mx-auto shadow-inner">
              <ShieldCheck className="w-6 h-6" aria-hidden="true" />
            </div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-[var(--primary-accent-light)]">
              {brandName} · Restricted Portal
            </p>
            <h1 className="font-display text-2xl font-bold text-white">
              Admin Sign In
            </h1>
            <p className="text-xs sm:text-sm text-slate-400">
              Only authorized administrators can access this panel.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-rose-950/70 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2.5"
            >
              <AlertCircle
                className="w-4 h-4 shrink-0 mt-0.5 text-rose-400"
                aria-hidden="true"
              />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="admin-login-email"
                className="block text-xs font-semibold text-slate-300 mb-1.5"
              >
                Email Address
              </label>
              <div className="relative">
                <Mail
                  className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="admin-login-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@example.com"
                  className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-[var(--page-bg-dark)] border border-slate-700/90 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--primary-color)] focus:ring-2 focus:ring-[var(--primary-color)]/25 transition-colors"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="admin-login-password"
                className="block text-xs font-semibold text-slate-300 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock
                  className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="admin-login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter administrator password"
                  className="w-full h-11 pl-10 pr-11 rounded-xl bg-[var(--page-bg-dark)] border border-slate-700/90 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--primary-color)] focus:ring-2 focus:ring-[var(--primary-color)]/25 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-200 rounded-lg cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 mt-1 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] disabled:opacity-60 text-white text-sm font-semibold rounded-xl shadow-lg shadow-[var(--primary-dark)]/50 transition-colors flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-accent-light)]"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Verifying Admin Access...</span>
                </>
              ) : (
                <span>Sign In</span>
              )}
            </button>
          </form>

          <div className="pt-4 border-t border-[var(--card-border-dark)] flex justify-center">
            <button
              type="button"
              onClick={onBackToStore}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-[var(--primary-accent-light)] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Return to Storefront</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
