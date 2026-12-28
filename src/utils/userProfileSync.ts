import type { SignInMethod, UserProfile } from '../types/store';

const LEGACY_PLACEHOLDER_EMAIL = ['user', 'jolditopup.com'].join('@');

export interface FirebaseAuthUserLike {
  uid: string;
  email?: string | null;
  displayName?: string | null;
  photoURL?: string | null;
  providerData?: ReadonlyArray<{
    providerId?: string | null;
    email?: string | null;
  } | null> | null;
}

export interface UserProfileSyncOptions {
  currentUserEmail?: string | null;
  explicitEmail?: string | null;
  preferredName?: string;
  defaultDisplayName?: string;
  explicitPhotoURL?: string | null;
  preferAuthProfile?: boolean;
  signInMethod?: SignInMethod;
}

export interface NewUserProfileFields {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  signInMethod?: SignInMethod;
  walletBalance: number;
}

export interface ExistingUserProfileSyncPatch {
  email?: string;
  displayName?: string;
  photoURL?: string;
  signInMethod?: SignInMethod;
}

export interface ExistingUserProfileSyncResult {
  hasChanges: boolean;
  patch: ExistingUserProfileSyncPatch;
  merged: {
    displayName: string;
    email: string;
    photoURL: string;
    signInMethod?: SignInMethod;
    walletBalance: number;
  };
}

export interface EmailSourceRecord {
  userId?: string;
  userEmail?: string | null;
  billingEmail?: string | null;
}

export interface DisplaySignInMethodResult {
  method: 'google' | 'password' | 'unknown';
  inferred: boolean;
}

export function isLegacyPlaceholderEmail(
  email: string | null | undefined
): boolean {
  return (
    typeof email === 'string' &&
    email.trim().toLowerCase() === LEGACY_PLACEHOLDER_EMAIL
  );
}

export function isValidRealEmail(email: string | null | undefined): boolean {
  if (typeof email !== 'string') return false;
  const clean = email.trim();
  if (clean.length < 3 || clean.length > 120) return false;
  if (isLegacyPlaceholderEmail(clean)) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean);
}

/**
 * Resolves 'google' or 'password' from explicit option or Firebase providerData.
 */
export function resolveSignInMethod(
  user: Pick<FirebaseAuthUserLike, 'providerData'> | null | undefined,
  explicitMethod?: SignInMethod
): SignInMethod | undefined {
  if (explicitMethod === 'google' || explicitMethod === 'password') {
    return explicitMethod;
  }
  const providers = user?.providerData ?? [];
  for (const p of providers) {
    if (p?.providerId === 'google.com') return 'google';
  }
  for (const p of providers) {
    if (p?.providerId === 'password') return 'password';
  }
  return undefined;
}

/**
 * Resolves how the Admin Users table should display a user's sign-in method.
 * Uses the stored Firestore `signInMethod` when available; otherwise safely
 * infers Google from a Google avatar URL or returns 'unknown'.
 */
export function getDisplaySignInMethod(
  user: Pick<UserProfile, 'signInMethod' | 'email' | 'photoURL'>
): DisplaySignInMethodResult {
  if (user.signInMethod === 'google') {
    return { method: 'google', inferred: false };
  }
  if (user.signInMethod === 'password') {
    return { method: 'password', inferred: false };
  }
  const photo = (user.photoURL ?? '').trim().toLowerCase();
  if (photo.includes('googleusercontent.com')) {
    return { method: 'google', inferred: true };
  }
  return { method: 'unknown', inferred: false };
}

export function isSafeAvatarUrl(url: string | null | undefined): boolean {
  if (typeof url !== 'string') return false;
  const clean = url.trim();
  if (!clean) return false;
  return (
    clean.startsWith('https://') ||
    clean.startsWith('http://') ||
    clean.startsWith('/')
  );
}

export function getUserAvatarInitials(displayName: string | null | undefined): string {
  const clean = (displayName ?? '').trim();
  if (!clean) return 'U';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

/**
 * Safely decodes the email claim from a Google OAuth JWT idToken (if present).
 */
export function decodeJwtEmail(idToken: string | null | undefined): string {
  if (typeof idToken !== 'string') return '';
  const parts = idToken.split('.');
  if (parts.length < 2) return '';
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const jsonStr =
      typeof atob === 'function'
        ? atob(padded)
        : Buffer.from(padded, 'base64').toString('utf8');
    const payload = JSON.parse(jsonStr) as { email?: unknown };
    return isValidRealEmail(payload.email as string)
      ? String(payload.email).trim().slice(0, 120)
      : '';
  } catch {
    return '';
  }
}

/**
 * Builds a uid -> email lookup map from existing orders, deposits, tickets,
 * and refund requests so the Admin Panel can display and backfill emails for
 * users whose Firestore `users/{uid}.email` field was previously empty.
 */
export function extractUserEmailsFromRecords(
  ...collections: ReadonlyArray<ReadonlyArray<EmailSourceRecord>>
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const list of collections) {
    for (const record of list) {
      const uid = typeof record.userId === 'string' ? record.userId.trim() : '';
      if (!uid || result[uid]) continue;
      const candidates = [record.userEmail, record.billingEmail];
      for (const candidate of candidates) {
        if (isValidRealEmail(candidate)) {
          result[uid] = String(candidate).trim().slice(0, 120);
          break;
        }
      }
    }
  }
  return result;
}

export function formatAdminUserDisplayEmail(
  email: string | null | undefined,
  recoveredEmail?: string | null
): string {
  if (isValidRealEmail(email)) {
    return String(email).trim();
  }
  if (isValidRealEmail(recoveredEmail)) {
    return String(recoveredEmail).trim();
  }
  return 'No Email (Google)';
}

/**
 * Extracts the real authenticated email from a Firebase User object,
 * checking user.email, explicitEmail (OAuth profile / JWT / signup form),
 * auth.currentUser.email, and providerData[].email.
 * Never returns any hardcoded fallback domain email.
 */
export function resolveFirebaseUserEmail(
  user: Pick<FirebaseAuthUserLike, 'email' | 'providerData'> | null | undefined,
  currentUserEmail?: string | null,
  explicitEmail?: string | null
): string {
  const candidates: Array<string | null | undefined> = [
    user?.email,
    explicitEmail,
    currentUserEmail,
    ...(user?.providerData?.map((provider) => provider?.email) ?? []),
  ];

  for (const candidate of candidates) {
    if (isValidRealEmail(candidate)) {
      return String(candidate).trim().slice(0, 120);
    }
  }

  return '';
}

export function buildNewUserProfileFields(
  user: FirebaseAuthUserLike,
  options: UserProfileSyncOptions = {}
): NewUserProfileFields {
  const email = resolveFirebaseUserEmail(
    user,
    options.currentUserEmail,
    options.explicitEmail
  );
  const fallbackName = options.defaultDisplayName || 'User';
  const displayName = (
    options.preferredName?.trim() ||
    user.displayName?.trim() ||
    fallbackName
  ).slice(0, 80);
  const photoURL = (
    user.photoURL?.trim() ||
    options.explicitPhotoURL?.trim() ||
    ''
  ).slice(0, 500);
  const signInMethod = resolveSignInMethod(user, options.signInMethod);

  return {
    uid: user.uid,
    displayName,
    email,
    photoURL,
    ...(signInMethod ? { signInMethod } : {}),
    walletBalance: 0,
  };
}

export function buildExistingUserProfileSyncPatch(
  existingData: Record<string, unknown>,
  user: FirebaseAuthUserLike,
  options: UserProfileSyncOptions = {}
): ExistingUserProfileSyncResult {
  const authEmail = resolveFirebaseUserEmail(
    user,
    options.currentUserEmail,
    options.explicitEmail
  );
  const rawExistingEmail =
    typeof existingData.email === 'string'
      ? existingData.email.trim().slice(0, 120)
      : '';
  const hasLegacyEmail = isLegacyPlaceholderEmail(rawExistingEmail);
  const existingEmail = hasLegacyEmail ? '' : rawExistingEmail;

  const existingDisplayName =
    typeof existingData.displayName === 'string'
      ? existingData.displayName.trim().slice(0, 80)
      : '';
  const existingPhotoURL =
    typeof existingData.photoURL === 'string'
      ? existingData.photoURL.trim().slice(0, 500)
      : '';
  const existingSignInMethod: SignInMethod | undefined =
    existingData.signInMethod === 'google' ||
    existingData.signInMethod === 'password'
      ? existingData.signInMethod
      : undefined;
  const walletBalance =
    typeof existingData.walletBalance === 'number' &&
    Number.isFinite(existingData.walletBalance)
      ? Math.max(0, existingData.walletBalance)
      : 0;

  const patch: ExistingUserProfileSyncPatch = {};

  if (hasLegacyEmail) {
    patch.email = authEmail || '';
  } else if (
    authEmail &&
    (!existingEmail || existingEmail.toLowerCase() !== authEmail.toLowerCase())
  ) {
    patch.email = authEmail;
  }

  const resolvedMethod = resolveSignInMethod(user, options.signInMethod);
  if (!existingSignInMethod && resolvedMethod) {
    patch.signInMethod = resolvedMethod;
  }

  const candidateDisplayName = (
    options.preferredName?.trim() ||
    user.displayName?.trim() ||
    ''
  ).slice(0, 80);

  if (
    candidateDisplayName &&
    (!existingDisplayName ||
      existingDisplayName === 'User' ||
      existingDisplayName === 'Gamer' ||
      existingDisplayName === 'Google User')
  ) {
    if (existingDisplayName !== candidateDisplayName) {
      patch.displayName = candidateDisplayName;
    }
  } else if (!existingDisplayName) {
    patch.displayName = (options.defaultDisplayName || 'User').slice(0, 80);
  }

  const candidatePhotoURL = (
    user.photoURL?.trim() ||
    options.explicitPhotoURL?.trim() ||
    ''
  ).slice(0, 500);
  if (
    candidatePhotoURL &&
    (!existingPhotoURL ||
      (options.preferAuthProfile && existingPhotoURL !== candidatePhotoURL))
  ) {
    patch.photoURL = candidatePhotoURL;
  }

  const mergedDisplayName = (
    patch.displayName ||
    existingDisplayName ||
    candidateDisplayName ||
    options.defaultDisplayName ||
    'User'
  ).slice(0, 80);
  const mergedEmail = (
    patch.email !== undefined ? patch.email : existingEmail
  ).slice(0, 120);
  const mergedPhotoURL = (patch.photoURL || existingPhotoURL).slice(0, 500);
  const mergedSignInMethod = patch.signInMethod || existingSignInMethod;

  return {
    hasChanges: Object.keys(patch).length > 0,
    patch,
    merged: {
      displayName: mergedDisplayName,
      email: mergedEmail,
      photoURL: mergedPhotoURL,
      ...(mergedSignInMethod ? { signInMethod: mergedSignInMethod } : {}),
      walletBalance,
    },
  };
}
