import { createFirebaseClients, verifyFirebaseIdToken } from './firebase.js';
import { jsonResponse } from './emonpayLogic.js';
import { buildRtdbReseedPayload } from './resetDefaults.js';

export const TRANSACTIONAL_COLLECTIONS = [
  'orders',
  'deposits',
  'recentFeed',
  'tickets',
  'refundRequests',
  'couponUsages',
  'paymentTransactions',
  'paymentWebhooks',
  'counters',
  'carts',
];

export const STORE_AND_ADMIN_COLLECTIONS = [
  'coupons',
  'users',
  'catalogProducts',
  'siteSettings',
  'admins',
  'adminAuditLogs',
];

export const BACKUP_COLLECTIONS = [
  ...TRANSACTIONAL_COLLECTIONS,
  ...STORE_AND_ADMIN_COLLECTIONS,
];

export const FULL_RESET_COLLECTIONS = [
  ...TRANSACTIONAL_COLLECTIONS,
  'coupons',
  'catalogProducts',
  'siteSettings',
  'adminAuditLogs',
];

export const RTDB_WIPE_ROOT_NODES = [
  'games',
  'banners',
  'settings',
  'siteSettings',
  'paymentChannels',
  'categories',
];

const DELETE_BATCH_CHUNK_SIZE = 400;

export function isServerDeleteConfirmationValid(input) {
  return String(input || '').trim() === 'DELETE';
}

export function isServerResetConfirmationValid(input) {
  return String(input || '').trim().toUpperCase() === 'RESET WEBSITE';
}

async function deleteDocsInCollection(fb, collectionName, excludeIds = new Set()) {
  const docs = await fb.fsListAllCollection(collectionName);
  const targets = docs.filter((doc) => doc && doc.id && !excludeIds.has(doc.id));
  let deleted = 0;

  for (let i = 0; i < targets.length; i += DELETE_BATCH_CHUNK_SIZE) {
    const chunk = targets.slice(i, i + DELETE_BATCH_CHUNK_SIZE);
    const writes = chunk.map((doc) => fb.makeDeleteWrite(collectionName, doc.id));
    await fb.fsCommit(writes);
    deleted += chunk.length;
  }

  return deleted;
}

export async function authenticateAdminRequest(request, env, createClientsFn = createFirebaseClients, verifyTokenFn = verifyFirebaseIdToken) {
  const fb = createClientsFn(env);

  let authUser;
  try {
    authUser = await verifyTokenFn(
      request.headers.get('Authorization'),
      fb.config.projectId
    );
  } catch (err) {
    return {
      ok: false,
      response: jsonResponse(
        { error: err instanceof Error ? err.message : 'Authentication required.' },
        401
      ),
    };
  }

  const isAdmin = await fb.isUserAdmin(authUser.uid, authUser.email, authUser.emailVerified);
  if (!isAdmin) {
    return {
      ok: false,
      response: jsonResponse({ error: 'Admin privileges required.' }, 403),
    };
  }

  return { ok: true, fb, authUser };
}

export async function executeBackupDatabase({ fb, adminUid }) {
  const firestoreBackup = {};

  for (const colName of BACKUP_COLLECTIONS) {
    const docs = await fb.fsListAllCollection(colName);
    const docsMap = {};
    for (const d of docs) {
      docsMap[d.id] = d.data;
    }
    firestoreBackup[colName] = docsMap;
  }

  const rtdbRaw = await fb.rtdbGet('');
  const rtdbBackup =
    rtdbRaw && typeof rtdbRaw === 'object' ? rtdbRaw : {};

  return {
    version: '2.0',
    exportedAt: new Date().toISOString(),
    exportedByAdminUid: adminUid,
    firestore: firestoreBackup,
    rtdb: rtdbBackup,
  };
}

export async function executePurgeTransactional({ fb, confirmation }) {
  if (!isServerDeleteConfirmationValid(confirmation)) {
    const err = new Error('Invalid confirmation text. Type DELETE to confirm.');
    err.statusCode = 400;
    throw err;
  }

  const counts = {};
  let totalDeleted = 0;

  for (const colName of TRANSACTIONAL_COLLECTIONS) {
    const deleted = await deleteDocsInCollection(fb, colName);
    counts[colName] = deleted;
    totalDeleted += deleted;
  }

  return {
    orders: counts.orders || 0,
    deposits: counts.deposits || 0,
    recentFeed: counts.recentFeed || 0,
    tickets: counts.tickets || 0,
    refundRequests: counts.refundRequests || 0,
    couponUsages: counts.couponUsages || 0,
    paymentTransactions: counts.paymentTransactions || 0,
    paymentWebhooks: counts.paymentWebhooks || 0,
    counters: counts.counters || 0,
    carts: counts.carts || 0,
    totalDeleted,
  };
}

export async function executeFullWebsiteReset({
  fb,
  adminUid,
  reseed = true,
  confirmation,
  nowMs = Date.now(),
}) {
  if (!isServerResetConfirmationValid(confirmation)) {
    const err = new Error('Invalid confirmation text. Type RESET WEBSITE to confirm.');
    err.statusCode = 400;
    throw err;
  }

  const counts = {};
  let totalFirestoreDeleted = 0;

  for (const colName of FULL_RESET_COLLECTIONS) {
    const deleted = await deleteDocsInCollection(fb, colName);
    counts[colName] = deleted;
    totalFirestoreDeleted += deleted;
  }

  const preservedSet = new Set([adminUid]);
  const deletedUsers = await deleteDocsInCollection(fb, 'users', preservedSet);
  const deletedAdmins = await deleteDocsInCollection(fb, 'admins', preservedSet);
  counts.users = deletedUsers;
  counts.admins = deletedAdmins;
  totalFirestoreDeleted += deletedUsers + deletedAdmins;

  let rtdbNodesCleared = 0;
  for (const nodeKey of RTDB_WIPE_ROOT_NODES) {
    await fb.rtdbDelete(nodeKey);
    rtdbNodesCleared += 1;
  }

  // Always store boolean `true` for RTDB admins/{uid} (never an object)
  await fb.rtdbPut('admins', { [adminUid]: true });

  if (reseed) {
    const seed = buildRtdbReseedPayload(nowMs);
    await fb.rtdbPut('games', seed.games);
    await fb.rtdbPut('banners', seed.banners);
    await fb.rtdbPut('settings', seed.settings);
  }

  return {
    ordersDeleted: counts.orders || 0,
    depositsDeleted: counts.deposits || 0,
    recentFeedDeleted: counts.recentFeed || 0,
    ticketsDeleted: counts.tickets || 0,
    refundRequestsDeleted: counts.refundRequests || 0,
    couponUsagesDeleted: counts.couponUsages || 0,
    paymentTransactionsDeleted: counts.paymentTransactions || 0,
    paymentWebhooksDeleted: counts.paymentWebhooks || 0,
    countersDeleted: counts.counters || 0,
    cartsDeleted: counts.carts || 0,
    couponsDeleted: counts.coupons || 0,
    usersDeleted: counts.users || 0,
    catalogProductsDeleted: counts.catalogProducts || 0,
    siteSettingsDeleted: counts.siteSettings || 0,
    adminAuditLogsDeleted: counts.adminAuditLogs || 0,
    adminsDeleted: counts.admins || 0,
    rtdbNodesCleared,
    totalFirestoreDeleted,
    reseeded: Boolean(reseed),
  };
}
