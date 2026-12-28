export interface AuthValidationResult {
  valid: boolean;
  error?: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateLoginForm(
  email: string,
  password: string
): AuthValidationResult {
  const cleanEmail = email.trim();
  if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
    return { valid: false, error: 'Please enter a valid email address.' };
  }
  if (!password || password.length < 6) {
    return {
      valid: false,
      error: 'Password must be at least 6 characters.',
    };
  }
  return { valid: true };
}

export function validateRegisterForm(
  fullName: string,
  email: string,
  password: string,
  confirmPassword: string
): AuthValidationResult {
  const cleanName = fullName.trim();
  if (cleanName.length < 2 || cleanName.length > 80) {
    return {
      valid: false,
      error: 'Full name must be between 2 and 80 characters.',
    };
  }

  const cleanEmail = email.trim();
  if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
    return { valid: false, error: 'Please enter a valid email address.' };
  }

  if (password.length < 6) {
    return {
      valid: false,
      error: 'Password must be at least 6 characters long.',
    };
  }

  if (password !== confirmPassword) {
    return {
      valid: false,
      error: 'Passwords do not match.',
    };
  }

  return { valid: true };
}

export function validateResetEmail(email: string): AuthValidationResult {
  const cleanEmail = email.trim();
  if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
    return {
      valid: false,
      error: 'Enter your account email address to receive a password reset link.',
    };
  }
  return { valid: true };
}

export function mapFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  const message =
    error instanceof Error ? error.message : String(error ?? '');

  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists. Please sign in instead.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'Invalid email or password. Please check your credentials and try again.';
  }
  if (code === 'auth/weak-password') {
    return 'Password is too weak. Use at least 6 characters.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  if (
    code === 'auth/operation-not-allowed' ||
    code === 'auth/admin-restricted-operation'
  ) {
    return 'Email/Password sign-in is not enabled yet in Firebase Authentication. Enable the Email/Password provider in your Firebase Console, or sign in with Google below.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Google sign-in popup was closed before completing.';
  }
  if (message.includes('operation-not-allowed')) {
    return 'Email/Password sign-in is not enabled yet in Firebase Authentication. Enable the Email/Password provider in your Firebase Console, or sign in with Google below.';
  }

  return 'Authentication could not be completed. Please try again.';
}
