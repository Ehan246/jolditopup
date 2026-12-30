import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildReleaseReservedCouponWrites,
  makeCouponUsageDocId,
  reserveCouponInTransaction,
  verifyAndConfirmCouponInTransaction,
} from './couponReservation.js';
import { finalizeEmonPayTransaction, markEmonPayFailed } from './fulfillment.js';

/**
 * In-memory transactional Firestore mock simulating optimistic concurrency control:
 * - Each transaction snapshots document versions it reads (`fsGetDoc`) and query results (`fsRunQuery`).
 * - `fsCommit` checks versions of every read doc (and query match set) against live store.
 * - On conflict, throws `{ code: 'ABORTED', status: 409 }`.
 * - Enforces `{ exists: false }` / `{ exists: true }` preconditions.
 */
function createMockFirestore(initialCollections = {}) {
  const store = new Map();
  let versionCounter = 1;
  let txCounter = 1;
  const activeTx = new Map();

  function key(col, id) {
    return `${col}/${id}`;
  }

  function clone(val) {
    return val === undefined ? undefined : JSON.parse(JSON.stringify(val));
  }

  for (const [col, docs] of Object.entries(initialCollections)) {
    for (const [id, data] of Object.entries(docs)) {
      store.set(key(col, id), { data: clone(data), version: versionCounter++ });
    }
  }

  function docName(col, id) {
    return `projects/test/databases/(default)/documents/${col}/${id}`;
  }

  function parseDocName(name) {
    const parts = String(name).split('/');
    return {
      col: parts[parts.length - 2],
      id: parts[parts.length - 1],
    };
  }

  function evalQuery(structuredQuery) {
    const col = structuredQuery.from?.[0]?.collectionId;
    const filters =
      structuredQuery.where?.compositeFilter?.filters ||
      (structuredQuery.where?.fieldFilter ? [structuredQuery.where] : []);

    const matches = [];
    for (const [k, entry] of store.entries()) {
      if (!k.startsWith(`${col}/`)) continue;
      const id = k.slice(col.length + 1);
      const ok = filters.every((f) => {
        const fp = f.fieldFilter?.field?.fieldPath;
        const val = f.fieldFilter?.value?.stringValue ?? f.fieldFilter?.value?.integerValue;
        return String(entry.data?.[fp] ?? '') === String(val ?? '');
      });
      if (ok) {
        matches.push({ id, name: docName(col, id), data: clone(entry.data), version: entry.version });
      }
    }
    return matches;
  }

  function conflictErr(msg = 'Transaction aborted due to concurrent modification') {
    const err = new Error(msg);
    err.code = 'ABORTED';
    err.status = 409;
    return err;
  }

  const fb = {
    docName,
    getRaw(col, id) {
      const entry = store.get(key(col, id));
      return entry ? clone(entry.data) : null;
    },
    setRaw(col, id, data) {
      store.set(key(col, id), { data: clone(data), version: versionCounter++ });
    },
    listRaw(col) {
      const out = [];
      for (const [k, entry] of store.entries()) {
        if (k.startsWith(`${col}/`)) {
          out.push({ id: k.slice(col.length + 1), data: clone(entry.data) });
        }
      }
      return out;
    },
    async fsBeginTransaction() {
      const id = `tx_${txCounter++}`;
      activeTx.set(id, { reads: new Map(), queries: [] });
      return id;
    },
    async fsRollback(txId) {
      activeTx.delete(txId);
    },
    async fsGetDoc(col, id, txId) {
      const k = key(col, id);
      const entry = store.get(k);
      if (txId && activeTx.has(txId)) {
        activeTx.get(txId).reads.set(k, entry ? entry.version : 0);
      }
      if (!entry) {
        return { exists: false, id, name: docName(col, id), data: null };
      }
      return { exists: true, id, name: docName(col, id), data: clone(entry.data) };
    },
    async fsRunQuery(structuredQuery, txId) {
      const rows = evalQuery(structuredQuery);
      if (txId && activeTx.has(txId)) {
        activeTx.get(txId).queries.push({
          structuredQuery,
          snapshotKey: rows.map((r) => `${r.id}:${r.version}`).sort().join(','),
        });
      }
      return rows.map(({ id, name, data }) => ({ id, name, data }));
    },
    makeSetWrite(col, id, data, tsFields = [], precond) {
      return { kind: 'set', col, id, data: clone(data), tsFields, precond };
    },
    makePatchWrite(col, id, data, tsFields = [], precond) {
      return { kind: 'patch', col, id, data: clone(data), tsFields, precond };
    },
    makeDeleteWrite(col, id, precond) {
      return { kind: 'delete', col, id, precond };
    },
    async fsCommit(writes, txId) {
      // Simulate microtask boundary so concurrent async callers interleave realistically
      await Promise.resolve();

      if (txId) {
        const tx = activeTx.get(txId);
        if (!tx) throw conflictErr('Unknown transaction');
        for (const [k, readVersion] of tx.reads.entries()) {
          const liveVersion = store.get(k)?.version ?? 0;
          if (liveVersion !== readVersion) {
            activeTx.delete(txId);
            throw conflictErr(`Read conflict on ${k}`);
          }
        }
        for (const q of tx.queries) {
          const liveKey = evalQuery(q.structuredQuery)
            .map((r) => `${r.id}:${r.version}`)
            .sort()
            .join(',');
          if (liveKey !== q.snapshotKey) {
            activeTx.delete(txId);
            throw conflictErr('Query conflict');
          }
        }
      }

      // Check preconditions before mutating
      for (const w of writes) {
        const k = key(w.col, w.id);
        const exists = store.has(k);
        if (w.precond?.exists === false && exists) {
          const err = new Error(`Document ${k} already exists`);
          err.code = 'ALREADY_EXISTS';
          err.status = 409;
          throw err;
        }
        if (w.precond?.exists === true && !exists) {
          const err = new Error(`Document ${k} does not exist`);
          err.code = 'NOT_FOUND';
          err.status = 404;
          throw err;
        }
      }

      const nowIso = new Date().toISOString();
      for (const w of writes) {
        const k = key(w.col, w.id);
        if (w.kind === 'delete') {
          store.delete(k);
        } else if (w.kind === 'set') {
          const next = clone(w.data);
          for (const f of w.tsFields || []) next[f] = nowIso;
          store.set(k, { data: next, version: versionCounter++ });
        } else if (w.kind === 'patch') {
          const cur = store.get(k)?.data ? clone(store.get(k).data) : {};
          const next = { ...cur, ...clone(w.data) };
          for (const f of w.tsFields || []) next[f] = nowIso;
          store.set(k, { data: next, version: versionCounter++ });
        }
      }

      if (txId) activeTx.delete(txId);
      return { ok: true, parseDocName };
    },
  };

  return fb;
}

test('makeCouponUsageDocId produces deterministic {COUPON}_{USER}_{ORDER} doc IDs', () => {
  const id = makeCouponUsageDocId('save50', 'user_abc123', 'ord_999');
  assert.equal(id, 'SAVE50_user-abc123_ord-999');
  assert.ok(id.length <= 128);
  assert.match(id, /^[A-Za-z0-9_-]+$/);
});

test('concurrent reservations for usageLimit=1 allow exactly one success and reject the other', async () => {
  const fb = createMockFirestore({
    coupons: {
      ONEUSE: {
        code: 'ONEUSE',
        type: 'fixed',
        value: 50,
        minOrderAmount: 100,
        usageLimit: 1,
        perUserLimit: 1,
        usedCount: 0,
        active: true,
      },
    },
  });

  async function attemptReserve(userId, orderId) {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const txId = await fb.fsBeginTransaction();
      try {
        const res = await reserveCouponInTransaction({
          fb,
          txId,
          couponCode: 'ONEUSE',
          userId,
          orderId,
          orderNumber: `JT-${orderId.toUpperCase()}`,
          subtotalBdt: 500,
          usageStatus: 'reserved',
        });
        if (!res.valid) {
          await fb.fsRollback(txId);
          return { ok: false, error: res.error, statusCode: res.statusCode };
        }
        await fb.fsCommit(res.writes, txId);
        return { ok: true, usageDocId: res.usageDocId, discountBdt: res.discountBdt };
      } catch (err) {
        await fb.fsRollback(txId);
        if ((err.code === 'ABORTED' || err.status === 409) && attempt < 2) continue;
        throw err;
      }
    }
    return { ok: false, error: 'retries exhausted' };
  }

  const [r1, r2] = await Promise.all([
    attemptReserve('user_1', 'ord_a'),
    attemptReserve('user_2', 'ord_b'),
  ]);

  const successes = [r1, r2].filter((r) => r.ok);
  const failures = [r1, r2].filter((r) => !r.ok);

  assert.equal(successes.length, 1);
  assert.equal(failures.length, 1);
  assert.equal(failures[0].statusCode, 400);
  assert.match(failures[0].error, /usage limit/i);

  assert.equal(fb.getRaw('coupons', 'ONEUSE').usedCount, 1);
  assert.equal(fb.listRaw('couponUsages').length, 1);
  assert.equal(fb.listRaw('couponUsages')[0].data.status, 'reserved');
});

test('concurrent reservations by same user for perUserLimit=1 allow exactly one success', async () => {
  const fb = createMockFirestore({
    coupons: {
      PERUSER: {
        code: 'PERUSER',
        type: 'fixed',
        value: 30,
        minOrderAmount: 100,
        usageLimit: 10,
        perUserLimit: 1,
        usedCount: 0,
        active: true,
      },
    },
  });

  async function attemptReserve(orderId) {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const txId = await fb.fsBeginTransaction();
      try {
        const res = await reserveCouponInTransaction({
          fb,
          txId,
          couponCode: 'PERUSER',
          userId: 'same_user',
          orderId,
          orderNumber: `JT-${orderId.toUpperCase()}`,
          subtotalBdt: 300,
          usageStatus: 'confirmed',
        });
        if (!res.valid) {
          await fb.fsRollback(txId);
          return { ok: false, error: res.error, statusCode: res.statusCode };
        }
        await fb.fsCommit(res.writes, txId);
        return { ok: true, usageDocId: res.usageDocId };
      } catch (err) {
        await fb.fsRollback(txId);
        if ((err.code === 'ABORTED' || err.status === 409) && attempt < 2) continue;
        throw err;
      }
    }
    return { ok: false, error: 'retries exhausted' };
  }

  const [r1, r2] = await Promise.all([attemptReserve('ord_1'), attemptReserve('ord_2')]);

  assert.equal([r1, r2].filter((r) => r.ok).length, 1);
  assert.equal([r1, r2].filter((r) => !r.ok).length, 1);
  assert.equal(fb.getRaw('coupons', 'PERUSER').usedCount, 1);
  assert.equal(fb.listRaw('couponUsages').length, 1);
});

test('finalizeEmonPayTransaction confirms reserved coupon without double-counting and is idempotent', async () => {
  const usageId = makeCouponUsageDocId('SAVE50', 'uid_1', 'ord_emon_1');
  const fb = createMockFirestore({
    coupons: {
      SAVE50: {
        code: 'SAVE50',
        type: 'fixed',
        value: 50,
        minOrderAmount: 100,
        usageLimit: 1,
        perUserLimit: 1,
        usedCount: 1, // Already reserved at create time
        active: true,
      },
    },
    couponUsages: {
      [usageId]: {
        couponId: 'SAVE50',
        couponCode: 'SAVE50',
        userId: 'uid_1',
        orderId: 'ord_emon_1',
        orderNumber: 'JT-10001',
        discountBdt: 50,
        status: 'reserved',
      },
    },
    orders: {
      ord_emon_1: {
        orderNumber: 'JT-10001',
        userId: 'uid_1',
        amountBdt: 150,
        status: 'Pending',
        couponCode: 'SAVE50',
        discountBdt: 50,
      },
    },
    recentFeed: {
      feed_ord_emon_1: { status: 'Pending' },
    },
    paymentTransactions: {
      ord_emon_1: {
        orderId: 'ord_emon_1',
        orderNumber: 'JT-10001',
        orderIds: ['ord_emon_1'],
        userId: 'uid_1',
        amount: 150,
        discountBdt: 50,
        couponCode: 'SAVE50',
        couponReserved: true,
        couponUsageId: usageId,
        status: 'Pending',
        processed: false,
      },
    },
  });

  const first = await finalizeEmonPayTransaction({
    fb,
    env: {},
    txnDocId: 'ord_emon_1',
    verifyResult: { transactionId: 'TXN_EMP_1', paidAmount: 150, parsed: {} },
    source: 'webhook',
  });

  assert.equal(first.alreadyProcessed, false);
  assert.equal(fb.getRaw('coupons', 'SAVE50').usedCount, 1); // NOT double-counted!
  assert.equal(fb.getRaw('couponUsages', usageId).status, 'confirmed');
  assert.equal(fb.getRaw('orders', 'ord_emon_1').status, 'Processing');
  assert.equal(fb.getRaw('paymentTransactions', 'ord_emon_1').processed, true);

  // Idempotent replay
  const second = await finalizeEmonPayTransaction({
    fb,
    env: {},
    txnDocId: 'ord_emon_1',
    verifyResult: { transactionId: 'TXN_EMP_1', paidAmount: 150, parsed: {} },
    source: 'verify',
  });

  assert.equal(second.alreadyProcessed, true);
  assert.equal(fb.getRaw('coupons', 'SAVE50').usedCount, 1);
});

test('finalizeEmonPayTransaction flags and marks Failed when reserved coupon is missing or over limit', async () => {
  const fb = createMockFirestore({
    coupons: {
      MAXED: {
        code: 'MAXED',
        type: 'fixed',
        value: 50,
        minOrderAmount: 100,
        usageLimit: 1,
        perUserLimit: 1,
        usedCount: 2, // Exceeds usageLimit
        active: true,
      },
    },
    couponUsages: {
      MAXED_uid_9_ord_bad_1: {
        couponId: 'MAXED',
        couponCode: 'MAXED',
        userId: 'uid_9',
        orderId: 'ord_bad_1',
        orderNumber: 'JT-20001',
        discountBdt: 50,
        status: 'reserved',
      },
    },
    orders: {
      ord_bad_1: { orderNumber: 'JT-20001', userId: 'uid_9', amountBdt: 150, status: 'Pending' },
    },
    recentFeed: {
      feed_ord_bad_1: { status: 'Pending' },
    },
    paymentTransactions: {
      ord_bad_1: {
        orderId: 'ord_bad_1',
        orderNumber: 'JT-20001',
        orderIds: ['ord_bad_1'],
        userId: 'uid_9',
        amount: 150,
        discountBdt: 50,
        couponCode: 'MAXED',
        couponReserved: true,
        couponUsageId: 'MAXED_uid_9_ord_bad_1',
        status: 'Pending',
        processed: false,
      },
    },
  });

  await assert.rejects(
    () =>
      finalizeEmonPayTransaction({
        fb,
        env: {},
        txnDocId: 'ord_bad_1',
        verifyResult: { transactionId: 'TXN_BAD_1', paidAmount: 150, parsed: {} },
        source: 'webhook',
      }),
    (err) => err.statusCode === 409 && /usage limit exceeded/i.test(err.message)
  );

  assert.equal(fb.getRaw('paymentTransactions', 'ord_bad_1').status, 'Failed');
  assert.equal(fb.getRaw('paymentTransactions', 'ord_bad_1').flagged, true);
  assert.equal(fb.getRaw('paymentTransactions', 'ord_bad_1').processed, false);
  assert.equal(fb.getRaw('orders', 'ord_bad_1').status, 'Failed');
  assert.equal(fb.getRaw('recentFeed', 'feed_ord_bad_1').status, 'Failed');
});

test('verifyAndConfirmCouponInTransaction fails closed when couponReserved=true but usage doc missing', async () => {
  const fb = createMockFirestore({
    coupons: {
      GHOST: {
        code: 'GHOST',
        usageLimit: 5,
        perUserLimit: 1,
        usedCount: 1,
        active: true,
      },
    },
  });

  const txId = await fb.fsBeginTransaction();
  const check = await verifyAndConfirmCouponInTransaction({
    fb,
    txId,
    couponCode: 'GHOST',
    userId: 'uid_x',
    txnDocId: 'ord_ghost',
    txnData: { couponReserved: true, couponUsageId: 'GHOST_uid_x_ord_ghost' },
  });
  await fb.fsRollback(txId);

  assert.equal(check.ok, false);
  assert.equal(check.flagReason, 'COUPON_RESERVATION_MISSING');
});

test('markEmonPayFailed releases reserved coupon usage and decrements usedCount, leaving confirmed usages intact', async () => {
  const reservedUsageId = makeCouponUsageDocId('REL1', 'uid_r', 'ord_fail_1');
  const confirmedUsageId = makeCouponUsageDocId('REL1', 'uid_c', 'ord_done_1');
  const fb = createMockFirestore({
    coupons: {
      REL1: {
        code: 'REL1',
        usageLimit: 5,
        perUserLimit: 1,
        usedCount: 2,
        active: true,
      },
    },
    couponUsages: {
      [reservedUsageId]: {
        couponId: 'REL1',
        couponCode: 'REL1',
        userId: 'uid_r',
        orderId: 'ord_fail_1',
        orderNumber: 'JT-FAIL1',
        discountBdt: 25,
        status: 'reserved',
      },
      [confirmedUsageId]: {
        couponId: 'REL1',
        couponCode: 'REL1',
        userId: 'uid_c',
        orderId: 'ord_done_1',
        orderNumber: 'JT-DONE1',
        discountBdt: 25,
        status: 'confirmed',
      },
    },
    orders: {
      ord_fail_1: { status: 'Pending' },
      ord_done_1: { status: 'Pending' },
    },
    recentFeed: {
      feed_ord_fail_1: { status: 'Pending' },
      feed_ord_done_1: { status: 'Pending' },
    },
    paymentTransactions: {
      ord_fail_1: {
        orderId: 'ord_fail_1',
        orderIds: ['ord_fail_1'],
        userId: 'uid_r',
        couponCode: 'REL1',
        couponReserved: true,
        couponUsageId: reservedUsageId,
        status: 'Pending',
        processed: false,
      },
      ord_done_1: {
        orderId: 'ord_done_1',
        orderIds: ['ord_done_1'],
        userId: 'uid_c',
        couponCode: 'REL1',
        couponReserved: true,
        couponUsageId: confirmedUsageId,
        status: 'Pending',
        processed: false,
      },
    },
  });

  await markEmonPayFailed({ fb, txnDocId: 'ord_fail_1', reason: 'Gateway timeout' });

  assert.equal(fb.getRaw('paymentTransactions', 'ord_fail_1').status, 'Failed');
  assert.equal(fb.getRaw('orders', 'ord_fail_1').status, 'Failed');
  assert.equal(fb.getRaw('couponUsages', reservedUsageId), null);
  assert.equal(fb.getRaw('coupons', 'REL1').usedCount, 1);

  // Trying to release a confirmed usage must NOT delete it or decrement usedCount
  const txId = await fb.fsBeginTransaction();
  const noopWrites = await buildReleaseReservedCouponWrites({
    fb,
    txId,
    couponCode: 'REL1',
    userId: 'uid_c',
    txnDocId: 'ord_done_1',
    couponUsageId: confirmedUsageId,
  });
  await fb.fsRollback(txId);

  assert.equal(noopWrites.length, 0);
  assert.ok(fb.getRaw('couponUsages', confirmedUsageId));
  assert.equal(fb.getRaw('coupons', 'REL1').usedCount, 1);
});
