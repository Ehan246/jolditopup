// Cloudflare Workers compatible Firebase Auth JWT verifier, OAuth2 Service Account signer,
// Firestore REST client (with transactions), and Realtime Database REST reader.

export const DEFAULT_FIREBASE_PROJECT_ID = 'otp-send-bot';
export const DEFAULT_FIRESTORE_DATABASE_ID = 'ai-studio-19765edb-42e0-4dd3-a2c4-edde5a7bb63c';

const GOOGLE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';

let cachedJwks = null;
let cachedJwksExpiresAt = 0;

let cachedAccessToken = null;
let cachedAccessTokenExpiresAt = 0;
let cachedAccessTokenClientEmail = '';

function base64UrlEncodeBytes(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlEncodeJson(obj) {
  const json = JSON.stringify(obj);
  const bytes = new TextEncoder().encode(json);
  return base64UrlEncodeBytes(bytes);
}

function base64UrlDecodeToBytes(input) {
  const b64 = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (b64.length % 4)) % 4;
  const padded = b64 + '='.repeat(padLen);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeJwtPart(segment) {
  const bytes = base64UrlDecodeToBytes(segment);
  const text = new TextDecoder().decode(bytes);
  return JSON.parse(text);
}

function parsePemPrivateKey(pem) {
  const clean = String(pem || '')
    .replace(/\\n/g, '\n')
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export function getFirebaseEnvConfig(env) {
  let serviceAccount = null;
  const rawSa = env?.FIREBASE_SERVICE_ACCOUNT;
  if (rawSa && typeof rawSa === 'string') {
    try {
      serviceAccount = JSON.parse(rawSa);
    } catch {
      throw new Error('FIREBASE_SERVICE_ACCOUNT is not valid JSON.');
    }
  } else if (rawSa && typeof rawSa === 'object') {
    serviceAccount = rawSa;
  }

  const projectId =
    String(env?.FIREBASE_PROJECT_ID || serviceAccount?.project_id || DEFAULT_FIREBASE_PROJECT_ID).trim();
  const databaseId =
    String(env?.FIRESTORE_DATABASE_ID || DEFAULT_FIRESTORE_DATABASE_ID).trim();
  const rtdbUrl = String(
    env?.FIREBASE_DATABASE_URL || `https://${projectId}-default-rtdb.firebaseio.com`
  )
    .trim()
    .replace(/\/+$/, '');

  return {
    projectId,
    databaseId,
    rtdbUrl,
    serviceAccount,
  };
}

async function fetchGoogleJwks() {
  const now = Date.now();
  if (cachedJwks && now < cachedJwksExpiresAt) {
    return cachedJwks;
  }
  const res = await fetch(GOOGLE_JWKS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase public keys (${res.status}).`);
  }
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;
  const body = await res.json();
  cachedJwks = body.keys || [];
  cachedJwksExpiresAt = now + Math.max(60 * 1000, ttlMs - 30 * 1000);
  return cachedJwks;
}

export async function verifyFirebaseIdToken(authHeaderOrToken, projectId) {
  const raw = String(authHeaderOrToken || '').trim();
  const token = raw.toLowerCase().startsWith('bearer ') ? raw.slice(7).trim() : raw;
  if (!token) {
    throw new Error('Missing Firebase authentication token.');
  }

  const segments = token.split('.');
  if (segments.length !== 3) {
    throw new Error('Malformed Firebase authentication token.');
  }

  const [headerSeg, payloadSeg, sigSeg] = segments;
  let header;
  let payload;
  try {
    header = decodeJwtPart(headerSeg);
    payload = decodeJwtPart(payloadSeg);
  } catch {
    throw new Error('Invalid Firebase authentication token encoding.');
  }

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported Firebase token signing algorithm.');
  }

  const keys = await fetchGoogleJwks();
  let jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    // Force refresh once in case of key rotation
    cachedJwksExpiresAt = 0;
    const refreshed = await fetchGoogleJwks();
    jwk = refreshed.find((k) => k.kid === header.kid);
  }
  if (!jwk) {
    throw new Error('Unable to match Firebase token signing key.');
  }

  const cryptoKey = await crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify']
  );

  const signingInput = new TextEncoder().encode(`${headerSeg}.${payloadSeg}`);
  const signatureBytes = base64UrlDecodeToBytes(sigSeg);
  const verified = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    signatureBytes,
    signingInput
  );

  if (!verified) {
    throw new Error('Invalid Firebase token signature.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;

  if (payload.aud !== projectId) {
    throw new Error('Firebase token audience mismatch.');
  }
  if (payload.iss !== expectedIssuer) {
    throw new Error('Firebase token issuer mismatch.');
  }
  if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) {
    throw new Error('Firebase token missing subject UID.');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Firebase session expired. Please sign in again.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Firebase token issued-at time is invalid.');
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : '',
    emailVerified: payload.email_verified === true,
    name: typeof payload.name === 'string' ? payload.name : '',
  };
}

export async function getGoogleAccessToken(serviceAccount) {
  if (!serviceAccount?.client_email || !serviceAccount?.private_key) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT secret is missing or incomplete.');
  }

  const now = Date.now();
  if (
    cachedAccessToken &&
    cachedAccessTokenClientEmail === serviceAccount.client_email &&
    now < cachedAccessTokenExpiresAt
  ) {
    return cachedAccessToken;
  }

  const nowSec = Math.floor(now / 1000);
  const headerB64 = base64UrlEncodeJson({ alg: 'RS256', typ: 'JWT' });
  const claimB64 = base64UrlEncodeJson({
    iss: serviceAccount.client_email,
    scope:
      'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.database https://www.googleapis.com/auth/userinfo.email',
    aud: GOOGLE_TOKEN_URL,
    iat: nowSec,
    exp: nowSec + 3600,
  });

  const keyData = parsePemPrivateKey(serviceAccount.private_key);
  const signingKey = await crypto.subtle.importKey(
    'pkcs8',
    keyData,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    signingKey,
    new TextEncoder().encode(`${headerB64}.${claimB64}`)
  );

  const assertion = `${headerB64}.${claimB64}.${base64UrlEncodeBytes(new Uint8Array(signature))}`;

  const tokenRes = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }).toString(),
  });

  const tokenBody = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !tokenBody.access_token) {
    throw new Error(
      `Failed to mint Google OAuth access token: ${tokenBody.error_description || tokenBody.error || tokenRes.status}`
    );
  }

  const expiresInSec = Number(tokenBody.expires_in || 3600);
  cachedAccessToken = tokenBody.access_token;
  cachedAccessTokenClientEmail = serviceAccount.client_email;
  cachedAccessTokenExpiresAt = now + Math.max(60, expiresInSec - 120) * 1000;
  return cachedAccessToken;
}

// Firestore Value Serialization Helpers
export function toFirestoreValue(val) {
  if (val === null || val === undefined) return { nullValue: null };
  if (val instanceof Date) return { timestampValue: val.toISOString() };
  if (typeof val === 'object' && val.__firestoreTimestamp) {
    return { timestampValue: String(val.__firestoreTimestamp) };
  }
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    if (Number.isInteger(val)) return { integerValue: String(val) };
    return { doubleValue: val };
  }
  if (typeof val === 'string') return { stringValue: val };
  if (Array.isArray(val)) {
    return {
      arrayValue: {
        values: val.map((item) => toFirestoreValue(item)),
      },
    };
  }
  if (typeof val === 'object') {
    const fields = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) {
        fields[k] = toFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

export function toFirestoreFields(obj) {
  const fields = {};
  for (const [k, v] of Object.entries(obj || {})) {
    if (v !== undefined) {
      fields[k] = toFirestoreValue(v);
    }
  }
  return fields;
}

export function fromFirestoreValue(val) {
  if (!val || typeof val !== 'object') return null;
  if ('nullValue' in val) return null;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('stringValue' in val) return String(val.stringValue);
  if ('timestampValue' in val) return String(val.timestampValue);
  if ('arrayValue' in val) {
    const vals = val.arrayValue?.values || [];
    return vals.map((item) => fromFirestoreValue(item));
  }
  if ('mapValue' in val) {
    const fields = val.mapValue?.fields || {};
    const out = {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = fromFirestoreValue(v);
    }
    return out;
  }
  return null;
}

export function fromFirestoreDocument(doc) {
  if (!doc || !doc.name) return null;
  const parts = String(doc.name).split('/');
  const id = parts[parts.length - 1];
  const fields = doc.fields || {};
  const data = {};
  for (const [k, v] of Object.entries(fields)) {
    data[k] = fromFirestoreValue(v);
  }
  return {
    id,
    name: doc.name,
    data,
    updateTime: doc.updateTime || null,
  };
}

export function createFirebaseClients(env) {
  const config = getFirebaseEnvConfig(env);
  const baseDocsRoot = `projects/${config.projectId}/databases/${config.databaseId}/documents`;
  const firestoreBaseUrl = `https://firestore.googleapis.com/v1/${baseDocsRoot}`;
  const dbBaseUrl = `https://firestore.googleapis.com/v1/projects/${config.projectId}/databases/${config.databaseId}`;

  async function authHeaders() {
    const token = await getGoogleAccessToken(config.serviceAccount);
    return {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };
  }

  function docName(collection, docId) {
    return `${baseDocsRoot}/${collection}/${docId}`;
  }

  async function fsGetDoc(collection, docId, transactionId) {
    const headers = await authHeaders();
    const url = new URL(`${firestoreBaseUrl}/${encodeURIComponent(collection)}/${encodeURIComponent(docId)}`);
    if (transactionId) {
      url.searchParams.set('transaction', transactionId);
    }
    const res = await fetch(url.toString(), { headers });
    if (res.status === 404) {
      return { exists: false, id: docId, data: null, name: docName(collection, docId) };
    }
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(body.error?.message || `Firestore get failed (${res.status})`);
    }
    const parsed = fromFirestoreDocument(body);
    return {
      exists: true,
      id: parsed.id,
      name: parsed.name,
      data: parsed.data,
      updateTime: parsed.updateTime,
    };
  }

  async function fsListCollection(collection, pageSize = 100) {
    const headers = await authHeaders();
    const url = new URL(`${firestoreBaseUrl}/${encodeURIComponent(collection)}`);
    url.searchParams.set('pageSize', String(pageSize));
    const res = await fetch(url.toString(), { headers });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(body.error?.message || `Firestore list failed (${res.status})`);
    }
    return (body.documents || []).map((d) => fromFirestoreDocument(d)).filter(Boolean);
  }

  async function fsListAllCollection(collection, pageSize = 300) {
    const headers = await authHeaders();
    const allDocs = [];
    let pageToken = '';

    do {
      const url = new URL(`${firestoreBaseUrl}/${encodeURIComponent(collection)}`);
      url.searchParams.set('pageSize', String(pageSize));
      if (pageToken) {
        url.searchParams.set('pageToken', pageToken);
      }
      const res = await fetch(url.toString(), { headers });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error?.message || `Firestore list failed (${res.status})`);
      }
      const pageDocs = (body.documents || [])
        .map((d) => fromFirestoreDocument(d))
        .filter(Boolean);
      allDocs.push(...pageDocs);
      pageToken = typeof body.nextPageToken === 'string' ? body.nextPageToken : '';
    } while (pageToken);

    return allDocs;
  }

  async function fsRunQuery(structuredQuery, transactionId) {
    const headers = await authHeaders();
    const payload = { structuredQuery };
    if (transactionId) {
      payload.transaction = transactionId;
    }
    const res = await fetch(`${firestoreBaseUrl}:runQuery`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    const body = await res.json().catch(() => ([]));
    if (!res.ok) {
      const msg = Array.isArray(body) ? body[0]?.error?.message : body?.error?.message;
      const err = new Error(msg || `Firestore query failed (${res.status})`);
      err.status = res.status;
      err.code = (Array.isArray(body) ? body[0]?.error?.status : body?.error?.status) || '';
      throw err;
    }
    return (Array.isArray(body) ? body : [])
      .filter((row) => row && row.document)
      .map((row) => fromFirestoreDocument(row.document))
      .filter(Boolean);
  }

  async function fsBeginTransaction() {
    const headers = await authHeaders();
    const res = await fetch(`${firestoreBaseUrl}:beginTransaction`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ options: { readWrite: {} } }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.transaction) {
      throw new Error(body.error?.message || `Failed to begin Firestore transaction (${res.status})`);
    }
    return body.transaction;
  }

  async function fsCommit(writes, transactionId) {
    const headers = await authHeaders();
    const payload = { writes };
    if (transactionId) {
      payload.transaction = transactionId;
    }
    const res = await fetch(`${firestoreBaseUrl}:commit`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(body.error?.message || `Firestore commit failed (${res.status})`);
      err.status = res.status;
      err.code = body.error?.status || '';
      throw err;
    }
    return body;
  }

  async function fsRollback(transactionId) {
    if (!transactionId) return;
    try {
      const headers = await authHeaders();
      await fetch(`${dbBaseUrl}/documents:rollback`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ transaction: transactionId }),
      });
    } catch {
      // Best-effort rollback
    }
  }

  function makeSetWrite(collection, docId, dataObj, serverTimestampFields = [], currentDocumentPrecondition) {
    const write = {
      update: {
        name: docName(collection, docId),
        fields: toFirestoreFields(dataObj),
      },
    };
    if (currentDocumentPrecondition) {
      write.currentDocument = currentDocumentPrecondition;
    }
    if (serverTimestampFields.length > 0) {
      write.updateTransforms = serverTimestampFields.map((fieldPath) => ({
        fieldPath,
        setToServerValue: 'REQUEST_TIME',
      }));
    }
    return write;
  }

  function makePatchWrite(collection, docId, dataObj, serverTimestampFields = [], currentDocumentPrecondition) {
    const keys = [
      ...Object.keys(dataObj || {}).filter((k) => dataObj[k] !== undefined),
      ...serverTimestampFields,
    ];
    const uniqueKeys = Array.from(new Set(keys));
    const write = {
      update: {
        name: docName(collection, docId),
        fields: toFirestoreFields(dataObj),
      },
      updateMask: {
        fieldPaths: uniqueKeys,
      },
    };
    if (currentDocumentPrecondition) {
      write.currentDocument = currentDocumentPrecondition;
    }
    if (serverTimestampFields.length > 0) {
      write.updateTransforms = serverTimestampFields.map((fieldPath) => ({
        fieldPath,
        setToServerValue: 'REQUEST_TIME',
      }));
    }
    return write;
  }

  function makeDeleteWrite(collection, docId, currentDocumentPrecondition) {
    const write = {
      delete: docName(collection, docId),
    };
    if (currentDocumentPrecondition) {
      write.currentDocument = currentDocumentPrecondition;
    }
    return write;
  }

  async function rtdbRequest(method, path, bodyData) {
    const token = await getGoogleAccessToken(config.serviceAccount);
    const cleanPath = String(path || '').replace(/^\/+|\/+$/g, '');
    const suffix = cleanPath ? `/${cleanPath}.json` : '/.json';
    const buildUrl = (base) => `${base}${suffix}?access_token=${encodeURIComponent(token)}`;
    const fetchOpts = {
      method,
      headers: bodyData !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: bodyData !== undefined ? JSON.stringify(bodyData) : undefined,
    };

    let res = await fetch(buildUrl(config.rtdbUrl), fetchOpts);
    if (res.status === 404 && !env?.FIREBASE_DATABASE_URL) {
      const legacyBase = `https://${config.projectId}.firebaseio.com`;
      res = await fetch(buildUrl(legacyBase), fetchOpts);
    }
    return res;
  }

  async function rtdbGet(path) {
    const cleanPath = String(path || '').replace(/^\/+|\/+$/g, '');
    const res = await rtdbRequest('GET', cleanPath);
    if (res.status === 404) return null;
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`RTDB read on "${cleanPath || '/'}" failed (${res.status}): ${txt}`);
    }
    return res.json();
  }

  async function rtdbPut(path, value) {
    const cleanPath = String(path || '').replace(/^\/+|\/+$/g, '');
    const res = await rtdbRequest('PUT', cleanPath, value);
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`RTDB write on "${cleanPath || '/'}" failed (${res.status}): ${txt}`);
    }
    return res.json().catch(() => value);
  }

  async function rtdbDelete(path) {
    const cleanPath = String(path || '').replace(/^\/+|\/+$/g, '');
    const res = await rtdbRequest('DELETE', cleanPath);
    if (res.status === 404) return null;
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`RTDB delete on "${cleanPath || '/'}" failed (${res.status}): ${txt}`);
    }
    return null;
  }

  async function isUserAdmin(uid, email = '', emailVerified = false) {
    if (uid === 'gKDDnc0ecYd9FuDB6dutqpOeoTm1') return true;
    if (emailVerified && email.toLowerCase() === 'gamerehan65@gmail.com') return true;
    const adminDoc = await fsGetDoc('admins', uid);
    if (adminDoc.exists) return true;
    const rtdbFlag = await rtdbGet(`admins/${uid}`).catch(() => null);
    return rtdbFlag === true;
  }

  return {
    config,
    docName,
    fsGetDoc,
    fsListCollection,
    fsListAllCollection,
    fsRunQuery,
    fsBeginTransaction,
    fsCommit,
    fsRollback,
    makeSetWrite,
    makePatchWrite,
    makeDeleteWrite,
    rtdbGet,
    rtdbPut,
    rtdbDelete,
    isUserAdmin,
  };
}
