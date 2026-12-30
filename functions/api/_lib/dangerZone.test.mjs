import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BACKUP_COLLECTIONS,
  FULL_RESET_COLLECTIONS,
  RTDB_WIPE_ROOT_NODES,
  TRANSACTIONAL_COLLECTIONS,
  authenticateAdminRequest,
  executeBackupDatabase,
  executeFullWebsiteReset,
  executePurgeTransactional,
} from './dangerZone.js';

function createMockFirebaseClient(options = {}) {
  const firestore = structuredClone(
    options.firestore || {
      orders: { o1: { amountBdt: 100 } },
      deposits: { d1: { amountBdt: 50 } },
      recentFeed: { f1: { orderId: 'o1' } },
      tickets: { t1: { subject: 'Help' } },
      refundRequests: { r1: { orderId: 'o1' } },
      couponUsages: { cu1: { couponId: 'WELCOME' } },
      paymentTransactions: { pt1: { txnId: 'tx_1', status: 'Completed' } },
      paymentWebhooks: { pw1: { eventId: 'evt_1' } },
      counters: { deposits: { lastNumber: 10002 } },
      carts: { u1: { items: [] } },
      coupons: { WELCOME: { code: 'WELCOME' } },
      users: { admin_1: { role: 'admin' }, u1: { role: 'user' }, u2: { role: 'user' } },
      catalogProducts: { 'ff-diamond-bd': { title: 'FF' } },
      siteSettings: { manualMfs: { channels: [] } },
      admins: { admin_1: { uid: 'admin_1' }, stale_admin: { uid: 'stale_admin' } },
      adminAuditLogs: { aud1: { action: 'REVEAL_ORDER_CREDENTIAL' } },
    }
  );

  const rtdb = structuredClone(
    options.rtdb || {
      games: { 'ff-diamond-bd': { title: 'FF' } },
      banners: { b1: { imageUrl: 'https://example.com/b1.jpg' } },
      settings: { siteTitle: 'Custom Store' },
      admins: { admin_1: { uid: 'admin_1', email: 'broken@obj' }, stale_uid: true },
      siteSettings: { stale: true },
      paymentChannels: { stale: true },
      categories: { stale: true },
    }
  );

  const commitCalls = [];

  const fb = {
    config: { projectId: 'test-project' },
    async isUserAdmin(uid) {
      return options.isAdmin !== undefined ? Boolean(options.isAdmin) : uid === 'admin_1';
    },
    async fsListAllCollection(colName) {
      if (options.failCollection === colName) {
        throw new Error(`Simulated Firestore error reading ${colName}`);
      }
      const docs = firestore[colName] || {};
      return Object.entries(docs).map(([id, data]) => ({
        id,
        name: `projects/test/databases/default/documents/${colName}/${id}`,
        data,
      }));
    },
    makeDeleteWrite(colName, docId) {
      return { delete: `${colName}/${docId}` };
    },
    async fsCommit(writes) {
      if (options.failCommit) {
        throw new Error('Simulated Firestore commit error');
      }
      commitCalls.push(writes);
      for (const w of writes) {
        if (w.delete) {
          const [colName, docId] = w.delete.split('/');
          if (firestore[colName]) {
            delete firestore[colName][docId];
          }
        }
      }
      return {};
    },
    async rtdbGet(path) {
      if (options.failRtdbGet) {
        throw new Error('Simulated RTDB read error');
      }
      if (!path) return structuredClone(rtdb);
      return rtdb[path] ?? null;
    },
    async rtdbDelete(path) {
      if (options.failRtdbDelete === path) {
        throw new Error(`Simulated RTDB delete error on ${path}`);
      }
      delete rtdb[path];
      return null;
    },
    async rtdbPut(path, value) {
      if (options.failRtdbPut === path) {
        throw new Error(`Simulated RTDB write error on ${path}`);
      }
      rtdb[path] = structuredClone(value);
      return value;
    },
  };

  return { fb, firestore, rtdb, commitCalls };
}

test('authenticateAdminRequest rejects missing/invalid auth (401) and non-admins (403)', async () => {
  const { fb } = createMockFirebaseClient({ isAdmin: false });
  const req = new Request('https://example.com/api/admin/backup', {
    method: 'POST',
    headers: { Authorization: 'Bearer bad' },
  });

  const unauthRes = await authenticateAdminRequest(
    req,
    {},
    () => fb,
    async () => {
      throw new Error('Invalid token');
    }
  );
  assert.equal(unauthRes.ok, false);
  assert.equal(unauthRes.response.status, 401);

  const nonAdminRes = await authenticateAdminRequest(
    req,
    {},
    () => fb,
    async () => ({ uid: 'u1', email: 'u@example.com', emailVerified: true })
  );
  assert.equal(nonAdminRes.ok, false);
  assert.equal(nonAdminRes.response.status, 403);

  const { fb: adminFb } = createMockFirebaseClient({ isAdmin: true });
  const adminRes = await authenticateAdminRequest(
    req,
    {},
    () => adminFb,
    async () => ({ uid: 'admin_1', email: 'admin@example.com', emailVerified: true })
  );
  assert.equal(adminRes.ok, true);
  assert.equal(adminRes.authUser.uid, 'admin_1');
});

test('executeBackupDatabase exports ALL collections including paymentTransactions, paymentWebhooks, counters, carts, admins, adminAuditLogs and throws on errors', async () => {
  const { fb } = createMockFirebaseClient();
  const backup = await executeBackupDatabase({ fb, adminUid: 'admin_1' });

  for (const col of BACKUP_COLLECTIONS) {
    assert.ok(col in backup.firestore, `Backup must include Firestore collection ${col}`);
  }
  assert.ok('paymentTransactions' in backup.firestore);
  assert.ok('paymentWebhooks' in backup.firestore);
  assert.ok('counters' in backup.firestore);
  assert.ok('carts' in backup.firestore);
  assert.ok('admins' in backup.firestore);
  assert.ok('adminAuditLogs' in backup.firestore);
  assert.equal(backup.firestore.paymentTransactions.pt1.txnId, 'tx_1');
  assert.equal(backup.rtdb.settings.siteTitle, 'Custom Store');

  const { fb: failColFb } = createMockFirebaseClient({ failCollection: 'paymentTransactions' });
  await assert.rejects(
    () => executeBackupDatabase({ fb: failColFb, adminUid: 'admin_1' }),
    /Simulated Firestore error reading paymentTransactions/
  );

  const { fb: failRtdbFb } = createMockFirebaseClient({ failRtdbGet: true });
  await assert.rejects(
    () => executeBackupDatabase({ fb: failRtdbFb, adminUid: 'admin_1' }),
    /Simulated RTDB read error/
  );
});

test('executePurgeTransactional requires DELETE confirmation, clears all 10 transactional collections including paymentTransactions/paymentWebhooks/counters/carts, and preserves store/user collections', async () => {
  const { fb, firestore } = createMockFirebaseClient();

  await assert.rejects(
    () => executePurgeTransactional({ fb, confirmation: 'wrong' }),
    /Type DELETE to confirm/
  );

  const summary = await executePurgeTransactional({ fb, confirmation: 'DELETE' });
  assert.equal(summary.orders, 1);
  assert.equal(summary.deposits, 1);
  assert.equal(summary.paymentTransactions, 1);
  assert.equal(summary.paymentWebhooks, 1);
  assert.equal(summary.counters, 1);
  assert.equal(summary.carts, 1);
  assert.equal(summary.totalDeleted, 10);

  for (const col of TRANSACTIONAL_COLLECTIONS) {
    assert.deepEqual(firestore[col], {}, `${col} should be empty after purge`);
  }
  assert.ok(firestore.users.u1, 'Users must be preserved during transactional purge');
  assert.ok(firestore.coupons.WELCOME, 'Coupons must be preserved');
  assert.ok(firestore.adminAuditLogs.aud1, 'Audit logs must be preserved during transactional purge');
});

test('executeFullWebsiteReset requires RESET WEBSITE confirmation, wipes all collections (preserving admin_1), writes boolean true to RTDB admins/{uid}, and reseeds all settings keys', async () => {
  const { fb, firestore, rtdb } = createMockFirebaseClient();

  await assert.rejects(
    () => executeFullWebsiteReset({ fb, adminUid: 'admin_1', confirmation: 'DELETE' }),
    /Type RESET WEBSITE to confirm/
  );

  const summary = await executeFullWebsiteReset({
    fb,
    adminUid: 'admin_1',
    reseed: true,
    confirmation: 'reset website',
    nowMs: 1700000000000,
  });

  for (const col of FULL_RESET_COLLECTIONS) {
    assert.deepEqual(firestore[col], {}, `${col} must be wiped on full reset`);
  }
  assert.deepEqual(Object.keys(firestore.users), ['admin_1']);
  assert.deepEqual(Object.keys(firestore.admins), ['admin_1']);
  assert.equal(summary.rtdbNodesCleared, RTDB_WIPE_ROOT_NODES.length);
  assert.equal(summary.reseeded, true);

  // Critical: RTDB admins/{uid} MUST be boolean true (never an object)
  assert.deepEqual(rtdb.admins, { admin_1: true });
  assert.equal(rtdb.admins.admin_1, true);

  // Legacy stray root paths must be gone
  assert.equal(rtdb.siteSettings, undefined);
  assert.equal(rtdb.paymentChannels, undefined);
  assert.equal(rtdb.categories, undefined);

  // Complete RTDB reseed checks
  assert.ok(rtdb.games['ff-diamond-bd']);
  assert.ok(rtdb.banners['slide-ff']);
  for (const requiredKey of [
    'siteTitle',
    'logoUrl',
    'faviconUrl',
    'bannersEmpty',
    'categories',
    'noticeBar',
    'popup',
    'footer',
    'support',
    'policies',
    'gameDescription',
    'themeColor',
    'glassEffect',
    'seo',
    'paymentGateways',
    'depositMethods',
    'automatedGateways',
    'general',
    'maintenance',
  ]) {
    assert.ok(
      requiredKey in rtdb.settings,
      `Reseeded RTDB settings must contain "${requiredKey}"`
    );
  }
  assert.equal(rtdb.settings.paymentGateways, null);
  assert.equal(rtdb.settings.depositMethods, null);
  assert.equal(rtdb.settings.themeColor, '#6d28d9');

  // Errors during RTDB wipe/write must NOT be swallowed
  const { fb: failRtdbFb } = createMockFirebaseClient({ failRtdbDelete: 'settings' });
  await assert.rejects(
    () =>
      executeFullWebsiteReset({
        fb: failRtdbFb,
        adminUid: 'admin_1',
        reseed: false,
        confirmation: 'RESET WEBSITE',
      }),
    /Simulated RTDB delete error on settings/
  );
});
