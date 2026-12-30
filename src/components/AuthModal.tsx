import { useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  getAdditionalUserInfo,
  GoogleAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { CheckCircle2, Eye, EyeOff, Lock, Mail, ShieldCheck, User as UserIcon, X } from 'lucide-react';
import { auth } from '../firebase';
import { ensureUserProfile } from '../services/storeService';
import {
  mapFirebaseAuthError,
  validateLoginForm,
  validateRegisterForm,
  validateResetEmail,
} from '../utils/authValidation';
import {
  decodeJwtEmail,
  isValidRealEmail,
  resolveFirebaseUserEmail,
} from '../utils/userProfileSync';

interface AuthModalProps {
  open: boolean;
  initialMode?: 'login' | 'register';
  initialNotice?: string | null;
  onClose: () => void;
  onAuthenticated: (displayName: string) => void;
}

export function AuthModal({
  open,
  initialMode = 'login',
  initialNotice,
  onClose,
  onAuthenticated,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const clearAuthFields = () => {
    setFullName('');
    setEmail('');
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setErrorMsg(null);
    setInfoMsg(null);
  };

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setErrorMsg(null);
      setInfoMsg(null);
    } else {
      clearAuthFields();
    }
  }, [open, initialMode]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const switchMode = (nextMode: 'login' | 'register') => {
    setMode(nextMode);
    clearAuthFields();
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (mode === 'login') {
      const check = validateLoginForm(email, password);
      if (!check.valid) {
        setErrorMsg(check.error ?? 'Invalid login details.');
        return;
      }

      setSubmitting(true);
      try {
        const cleanEmail = email.trim();
        const cred = await signInWithEmailAndPassword(
          auth,
          cleanEmail,
          password
        );
        const profile = await ensureUserProfile(cred.user, undefined, {
          explicitEmail: cleanEmail,
          signInMethod: 'password',
        });
        onAuthenticated(profile.displayName);
        onClose();
      } catch (err) {
        setErrorMsg(mapFirebaseAuthError(err));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const regCheck = validateRegisterForm(
      fullName,
      email,
      password,
      confirmPassword
    );
    if (!regCheck.valid) {
      setErrorMsg(regCheck.error ?? 'Invalid registration details.');
      return;
    }

    setSubmitting(true);
    try {
      const cleanName = fullName.trim();
      const cleanEmail = email.trim();
      const cred = await createUserWithEmailAndPassword(
        auth,
        cleanEmail,
        password
      );
      await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});
      await sendEmailVerification(cred.user).catch(() => {});
      const profile = await ensureUserProfile(cred.user, cleanName, {
        explicitEmail: cleanEmail,
        signInMethod: 'password',
      });
      onAuthenticated(profile.displayName);
      onClose();
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordReset = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    const check = validateResetEmail(email);
    if (!check.valid) {
      setErrorMsg(check.error ?? 'Enter your email address.');
      return;
    }

    setSubmitting(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setInfoMsg(`Password reset instructions sent to ${email.trim()}.`);
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setGoogleSubmitting(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.addScope('email');
      provider.addScope('profile');
      provider.setCustomParameters({ prompt: 'select_account' });

      const userCredential = await signInWithPopup(auth, provider);
      const additionalInfo = getAdditionalUserInfo(userCredential);
      const googleProfile = (additionalInfo?.profile ?? {}) as {
        email?: unknown;
        name?: unknown;
        picture?: unknown;
      };
      const oauthCred = GoogleAuthProvider.credentialFromResult(userCredential);

      let resolvedEmail = resolveFirebaseUserEmail(
        userCredential.user,
        auth.currentUser?.email,
        (typeof googleProfile.email === 'string' && googleProfile.email) ||
          decodeJwtEmail(oauthCred?.idToken) ||
          undefined
      );
      let resolvedName =
        userCredential.user.displayName?.trim() ||
        (typeof googleProfile.name === 'string' ? googleProfile.name.trim() : '');
      let resolvedPhoto =
        userCredential.user.photoURL?.trim() ||
        (typeof googleProfile.picture === 'string'
          ? googleProfile.picture.trim()
          : '');

      // Fallback: if Firebase omitted top-level email, read it directly from Google userinfo using the OAuth access token.
      if (!resolvedEmail && oauthCred?.accessToken) {
        try {
          const resp = await fetch(
            'https://www.googleapis.com/oauth2/v3/userinfo',
            {
              headers: { Authorization: `Bearer ${oauthCred.accessToken}` },
            }
          );
          if (resp.ok) {
            const info = (await resp.json()) as {
              email?: unknown;
              name?: unknown;
              picture?: unknown;
            };
            if (isValidRealEmail(info.email as string)) {
              resolvedEmail = String(info.email).trim();
            }
            if (!resolvedName && typeof info.name === 'string') {
              resolvedName = info.name.trim();
            }
            if (!resolvedPhoto && typeof info.picture === 'string') {
              resolvedPhoto = info.picture.trim();
            }
          }
        } catch {
          // Ignore network errors from optional Google userinfo fallback
        }
      }

      const profile = await ensureUserProfile(
        userCredential.user,
        resolvedName || 'Google User',
        {
          preferAuthProfile: true,
          defaultDisplayName: 'Google User',
          explicitEmail: resolvedEmail || undefined,
          explicitPhotoURL: resolvedPhoto || undefined,
          signInMethod: 'google',
        }
      );
      onAuthenticated(profile.displayName);
      onClose();
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setGoogleSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-modal-dark rounded-2xl max-w-md w-full p-6 sm:p-7 shadow-2xl max-h-[92vh] overflow-y-auto text-slate-100">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[var(--primary-accent-light)]">
              JoldiTopUp Account
            </p>
            <h2
              id="auth-modal-title"
              className="font-display text-xl font-bold text-white mt-0.5"
            >
              {mode === 'login' ? 'Sign in to your account' : 'Create a new account'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            className="p-1.5 text-slate-400 hover:text-white hover:bg-[var(--surface-subtle-dark)] rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {initialNotice && (
          <div
            role="status"
            className="mt-4 p-3 rounded-xl bg-[var(--primary-color)]/15 border border-[var(--primary-border)]/45 text-xs font-semibold text-[var(--primary-accent-light)] flex items-center gap-2.5 shadow-xs"
          >
            <ShieldCheck className="w-4 h-4 shrink-0 text-[var(--primary-accent-light)]" aria-hidden="true" />
            <span>{initialNotice}</span>
          </div>
        )}

        {/* Mode Switcher */}
        <div
          role="tablist"
          aria-label="Authentication mode"
          className="mt-5 grid grid-cols-2 gap-1 p-1 bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] rounded-xl"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            onClick={() => switchMode('login')}
            className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              mode === 'login'
                ? 'bg-[var(--primary-color)] text-[var(--primary-on)] shadow-sm'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Login
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            onClick={() => switchMode('register')}
            className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              mode === 'register'
                ? 'bg-[var(--primary-color)] text-[var(--primary-on)] shadow-sm'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Register
          </button>
        </div>

        <form onSubmit={handleManualSubmit} className="mt-5 space-y-4">
          {mode === 'register' && (
            <div>
              <label
                htmlFor="auth-fullname-input"
                className="block text-xs font-semibold text-slate-300 mb-1.5"
              >
                Full Name
              </label>
              <div className="relative">
                <UserIcon
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="auth-fullname-input"
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-[var(--page-bg-dark)] text-white border border-[var(--card-border-dark)] placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] focus:border-[var(--primary-accent-light)]"
                />
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="auth-email-input"
              className="block text-xs font-semibold text-slate-300 mb-1.5"
            >
              Email Address
            </label>
            <div className="relative">
              <Mail
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="auth-email-input"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-[var(--page-bg-dark)] text-white border border-[var(--card-border-dark)] placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] focus:border-[var(--primary-accent-light)]"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="auth-password-input"
                className="block text-xs font-semibold text-slate-300"
              >
                Password
              </label>
              {mode === 'login' && (
                <button
                  type="button"
                  onClick={handlePasswordReset}
                  disabled={submitting}
                  className="text-xs font-medium text-[var(--primary-accent-light)] hover:text-white hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              )}
            </div>
            <div className="relative">
              <Lock
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="auth-password-input"
                type={showPassword ? 'text' : 'password'}
                autoComplete={
                  mode === 'login' ? 'current-password' : 'new-password'
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full pl-9 pr-10 py-2.5 text-sm bg-[var(--page-bg-dark)] text-white border border-[var(--card-border-dark)] placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] focus:border-[var(--primary-accent-light)]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {mode === 'register' && (
            <div>
              <label
                htmlFor="auth-confirm-password-input"
                className="block text-xs font-semibold text-slate-300 mb-1.5"
              >
                Confirm Password
              </label>
              <div className="relative">
                <Lock
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="auth-confirm-password-input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-[var(--page-bg-dark)] text-white border border-[var(--card-border-dark)] placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] focus:border-[var(--primary-accent-light)]"
                />
              </div>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-rose-500/15 border border-rose-500/40 text-xs font-medium text-rose-200 leading-relaxed"
            >
              {errorMsg}
            </div>
          )}

          {infoMsg && (
            <div
              role="status"
              className="p-3 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-xs font-medium text-emerald-200 flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{infoMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || googleSubmitting}
            className="w-full py-2.5 px-4 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] disabled:opacity-60 text-[var(--primary-on)] text-sm font-bold rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-accent-light)]"
          >
            {submitting
              ? mode === 'login'
                ? 'Signing in...'
                : 'Creating account...'
              : mode === 'login'
                ? 'Sign In'
                : 'Create Account'}
          </button>
        </form>

        {/* Extra Google Auth Option */}
        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-[var(--card-border-dark)]" aria-hidden="true" />
          <span className="text-xs font-medium text-slate-400">
            or continue with
          </span>
          <div className="h-px flex-1 bg-[var(--card-border-dark)]" aria-hidden="true" />
        </div>

        <button
          type="button"
          onClick={handleGoogleLogin}
          disabled={submitting || googleSubmitting}
          className="w-full py-2.5 px-4 bg-[var(--surface-subtle-dark)] hover:bg-[var(--primary-color)]/20 border border-[var(--card-border-dark)] hover:border-[var(--primary-accent-light)]/60 text-white text-sm font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-accent-light)]"
        >
          <svg
            className="w-4 h-4 shrink-0"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.14H1.02v3.14C3.03 21.15 7.21 24 12 24z"
            />
            <path
              fill="#FBBC05"
              d="M5.03 14.03c-.25-.74-.39-1.53-.39-2.34s.14-1.6.39-2.34V6.21H1.02C.37 7.51 0 8.98 0 10.69s.37 3.18 1.02 4.48l4.01-3.14z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.09 15.3 0 12 0 7.21 0 3.03 2.85 1.02 6.83l4.01 3.14c.98-2.95 3.73-5.22 6.97-5.22z"
            />
          </svg>
          <span>
            {googleSubmitting ? 'Connecting Google...' : 'Continue with Google'}
          </span>
        </button>
      </div>
    </div>
  );
}
