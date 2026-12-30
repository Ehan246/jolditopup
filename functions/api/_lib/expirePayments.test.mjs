import test from 'node:test';
import assert from 'node:assert/strict';
import { expireStalePayments } from './expirePayments.js';

const now = Date.parse('2026-12-30T12:00:00Z');
const row = (id, minutes, extra = {}) => ({
  id,
  data: {
    gateway: 'emonpay', status: 'Pending', processed: false, amount: 100, txnId: 'T1',
    createdAt: new Date(now - minutes * 60000).toISOString(), ...extra,
  },
});

async function run(rows, verifyReply) {
  const calls = { failed: [], finalized: [] };
  await expireStalePayments({
    fb: { fsRunQuery: async () => rows },
    env: { EMONPAY_API_KEY: 'k' },
    nowMs: now,
    limit: 5,
    deps: {
      verify: async () => verifyReply,
      fail: async ({ txnDocId }) => calls.failed.push(txnDocId),
      finalize: async ({ txnDocId }) => calls.finalized.push(txnDocId),
    },
  });
  return calls;
}

test('expires only old unpaid EmonPay payments', async () => {
  const calls = await run(
    [row('old', 90), row('new', 10), row('manual', 90, { gateway: 'bkash' })],
    { statusCode: 200, raw: { status: 'PENDING' } }
  );
  assert.deepEqual(calls.failed, ['old']);
});

test('a paid payment is completed, never expired', async () => {
  const calls = await run([row('old', 90)], {
    statusCode: 200,
    raw: { status: 'COMPLETED', amount: 100, transaction_id: 'T1', metadata: { order_id: 'old' } },
  });
  assert.deepEqual(calls, { failed: [], finalized: ['old'] });
});

test('nothing changes when the gateway cannot answer', async () => {
  const calls = await run([row('old', 90)], { statusCode: 500, raw: {} });
  assert.deepEqual(calls, { failed: [], finalized: [] });
});
