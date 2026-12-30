// Web Crypto API (AES-256-GCM) helper for encrypting and decrypting sensitive
// custom account fields (e.g., Facebook/Google/EA passwords, 2FA/backup codes, PINs).
// Compatible with Cloudflare Workers / Pages Functions and Node.js 20+.

export const ENCRYPTED_DETAIL_PLACEHOLDER = '[ENCRYPTED]';
export const PURGED_DETAIL_PLACEHOLDER = '[PURGED]';
export const REDACTED_CART_PLACEHOLDER = '[Re-enter at checkout]';

const SENSITIVE_KEY_REGEX =
  /(password|passwd|secret|passcode|2fa|two[\s-]*factor|otp|recovery\s*code|backup\s*code|security\s*code|\bpin\b)/i;

const ENVELOPE_VERSION = 1;
const ENVELOPE_ALG = 'AES-256-GCM';
const WEB_CRYPTO_ALG = 'AES-GCM';
const IV_LENGTH_BYTES = 12;
const KEY_LENGTH_BYTES = 32;

function bytesToBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(rawBase64) {
  const clean = String(rawBase64 || '').trim();
  if (!clean || !/^[A-Za-z0-9+/=]+$/.test(clean)) {
    throw new Error('Invalid base64 encoding.');
  }
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function isSensitiveOrderDetailKey(label) {
  const clean = String(label ?? '').trim();
  if (!clean) return false;
  return SENSITIVE_KEY_REGEX.test(clean);
}

export function isPlaceholderDetailValue(value) {
  const clean = String(value ?? '').trim();
  return (
    clean === ENCRYPTED_DETAIL_PLACEHOLDER ||
    clean === PURGED_DETAIL_PLACEHOLDER ||
    clean === REDACTED_CART_PLACEHOLDER
  );
}

export function hasSensitiveOrderDetails(orderDetails) {
  if (!orderDetails || typeof orderDetails !== 'object' || Array.isArray(orderDetails)) {
    return false;
  }
  for (const [key, rawVal] of Object.entries(orderDetails)) {
    if (!isSensitiveOrderDetailKey(key)) continue;
    const val = String(rawVal ?? '').trim();
    if (val && !isPlaceholderDetailValue(val)) {
      return true;
    }
  }
  return false;
}

export function sanitizeOrderDetailsMap(orderDetails) {
  if (!orderDetails || typeof orderDetails !== 'object' || Array.isArray(orderDetails)) {
    return {};
  }
  const out = {};
  const entries = Object.entries(orderDetails).slice(0, 20);
  for (const [rawKey, rawVal] of entries) {
    const key = String(rawKey ?? '').trim().slice(0, 40);
    if (!key) continue;
    out[key] = String(rawVal ?? '').slice(0, 300);
  }
  return out;
}

export function redactOrderDetails(orderDetails, placeholder = REDACTED_CART_PLACEHOLDER) {
  const clean = sanitizeOrderDetailsMap(orderDetails);
  const out = {};
  let redactedAny = false;
  for (const [key, val] of Object.entries(clean)) {
    if (isSensitiveOrderDetailKey(key) && val.trim() && !isPlaceholderDetailValue(val)) {
      out[key] = placeholder;
      redactedAny = true;
    } else {
      out[key] = val;
    }
  }
  return { details: out, redactedAny };
}

export async function importOrderEncryptionKey(base64Key) {
  const trimmed = String(base64Key ?? '').trim();
  if (!trimmed) {
    const err = new Error('ORDER_FIELD_ENCRYPTION_KEY is not configured on the server.');
    err.code = 'MISSING_KEY';
    throw err;
  }

  let keyBytes;
  try {
    keyBytes = base64ToBytes(trimmed);
  } catch {
    const err = new Error('ORDER_FIELD_ENCRYPTION_KEY must be a valid base64-encoded 32-byte key.');
    err.code = 'INVALID_KEY';
    throw err;
  }

  if (keyBytes.length !== KEY_LENGTH_BYTES) {
    const err = new Error(
      `ORDER_FIELD_ENCRYPTION_KEY must decode to exactly ${KEY_LENGTH_BYTES} bytes (got ${keyBytes.length}).`
    );
    err.code = 'INVALID_KEY';
    throw err;
  }

  return crypto.subtle.importKey('raw', keyBytes, { name: WEB_CRYPTO_ALG }, false, [
    'encrypt',
    'decrypt',
  ]);
}

export async function encryptSensitiveOrderDetails({ orderDetails, base64Key }) {
  const clean = sanitizeOrderDetailsMap(orderDetails);
  const maskedDetails = {};
  const secretPayloadObj = {};
  const sensitiveKeys = [];

  for (const [key, val] of Object.entries(clean)) {
    const trimmedVal = val.trim();
    if (isSensitiveOrderDetailKey(key) && trimmedVal && !isPlaceholderDetailValue(trimmedVal)) {
      secretPayloadObj[key] = val;
      maskedDetails[key] = ENCRYPTED_DETAIL_PLACEHOLDER;
      sensitiveKeys.push(key);
    } else {
      maskedDetails[key] = val;
    }
  }

  if (sensitiveKeys.length === 0) {
    return {
      encryptedPayload: null,
      maskedDetails,
      sensitiveKeys: [],
    };
  }

  const cryptoKey = await importOrderEncryptionKey(base64Key);
  const iv = new Uint8Array(IV_LENGTH_BYTES);
  crypto.getRandomValues(iv);

  const plaintextBytes = new TextEncoder().encode(JSON.stringify(secretPayloadObj));
  const cipherBuffer = await crypto.subtle.encrypt(
    { name: WEB_CRYPTO_ALG, iv },
    cryptoKey,
    plaintextBytes
  );

  const envelope = {
    v: ENVELOPE_VERSION,
    alg: ENVELOPE_ALG,
    iv: bytesToBase64(iv),
    ct: bytesToBase64(new Uint8Array(cipherBuffer)),
  };

  const encryptedPayload = bytesToBase64(
    new TextEncoder().encode(JSON.stringify(envelope))
  );

  return {
    encryptedPayload,
    maskedDetails,
    sensitiveKeys,
  };
}

export async function decryptSensitiveOrderDetails({ encryptedPayload, base64Key }) {
  const raw = String(encryptedPayload ?? '').trim();
  if (!raw) {
    throw new Error('No encrypted credential payload found on this order.');
  }

  let envelope;
  try {
    const decoded = new TextDecoder().decode(base64ToBytes(raw));
    envelope = JSON.parse(decoded);
  } catch {
    throw new Error('Encrypted credential payload is corrupted or unreadable.');
  }

  if (
    !envelope ||
    envelope.v !== ENVELOPE_VERSION ||
    envelope.alg !== ENVELOPE_ALG ||
    typeof envelope.iv !== 'string' ||
    typeof envelope.ct !== 'string'
  ) {
    throw new Error('Unsupported encrypted credential envelope format.');
  }

  const cryptoKey = await importOrderEncryptionKey(base64Key);
  const iv = base64ToBytes(envelope.iv);
  const ciphertext = base64ToBytes(envelope.ct);

  if (iv.length !== IV_LENGTH_BYTES) {
    throw new Error('Invalid encryption nonce length.');
  }

  let plaintextBuffer;
  try {
    plaintextBuffer = await crypto.subtle.decrypt(
      { name: WEB_CRYPTO_ALG, iv },
      cryptoKey,
      ciphertext
    );
  } catch {
    throw new Error('Unable to decrypt credentials (key mismatch or tampered payload).');
  }

  const parsed = JSON.parse(new TextDecoder().decode(plaintextBuffer));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Decrypted credential payload is malformed.');
  }

  const out = {};
  for (const [k, v] of Object.entries(parsed)) {
    out[String(k)] = String(v ?? '');
  }
  return out;
}
