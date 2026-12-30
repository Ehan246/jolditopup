import test from 'node:test';
import assert from 'node:assert/strict';
import { finalizeEmonPayTransaction } from './fulfillment.js';
import { validateDepositAmount } from './emonpayLogic.js';

function fakeFirebase() {
  const db = {
    'paymentTransactions/dep1': { type: 'deposit', userId: 'u1', amount: 500, orderNumber: 'JT-10001', processed: false },
    'users/u1': { walletBalance: 100 },
  };
  const write = (c, id, data) => ({ key: `${c}/${id}`, data });
  return {
    db,
    fsGetDoc: async (c, id) => ({ exists: `${c}/${id}` in db, id, data: db[`${c}/${id}`] }),
    fsBeginTransaction: async () => 'tx',
    fsRollback: async () => {},
    fsCommit: async (writes) => { for (const w of writes) db[w.key] = { ...db[w.key], ...w.data }; },
    makeSetWrite: write,
    makePatchWrite: write,
  };
}
const ok = { status: 'COMPLETED', paidAmount: 500, transactionId: 'TX12345', parsed: { orderId: 'dep1' } };
const run = (fb, verifyResult = ok) => finalizeEmonPayTransaction({ fb, env: {}, txnDocId: 'dep1', verifyResult });

test('credits once even when called twice', async () => {
  const fb = fakeFirebase();
  assert.equal((await run(fb)).alreadyProcessed, false);
  assert.equal((await run(fb)).alreadyProcessed, true);
  assert.equal(fb.db['users/u1'].walletBalance, 600);
  assert.equal(fb.db['deposits/dep1'].status, 'Completed');
});

test('no credit on wrong amount, status or reference', async () => {
  for (const bad of [{ paidAmount: 50 }, { status: 'PENDING' }, { parsed: { orderId: '' } }]) {
    const fb = fakeFirebase();
    await assert.rejects(run(fb, { ...ok, ...bad }));
    assert.equal(fb.db['users/u1'].walletBalance, 100);
  }
});

test('deposit limits use settings, else defaults', () => {
  for (const a of [99, 50001, 100.5, 'abc']) assert.equal(validateDepositAmount(a).valid, false);
  assert.equal(validateDepositAmount(100).valid, true);
  const limits = { minAmount: 10, maxAmount: 25000 };
  assert.equal(validateDepositAmount(10, limits).valid, true);
  assert.equal(validateDepositAmount(25001, limits).valid, false);
});

test('fallback credits deposit only when stored create-time txnId matches', async () => {
  const fallbackOk = {
    status: 'COMPLETED',
    paidAmount: 500,
    transactionId: 'IKMLQA475072',
    usedOrderIdFallback: true,
    parsed: { orderId: '' },
  };

  // Missing stored txnId -> rejects
  const fbMissing = fakeFirebase();
  await assert.rejects(run(fbMissing, fallbackOk));
  assert.equal(fbMissing.db['users/u1'].walletBalance, 100);

  // Mismatched stored txnId -> rejects
  const fbMismatch = fakeFirebase();
  fbMismatch.db['paymentTransactions/dep1'].txnId = 'DIFFERENT_TXN';
  await assert.rejects(run(fbMismatch, fallbackOk));
  assert.equal(fbMismatch.db['users/u1'].walletBalance, 100);

  // Exact matching stored txnId -> credits once
  const fbMatch = fakeFirebase();
  fbMatch.db['paymentTransactions/dep1'].txnId = 'IKMLQA475072';
  assert.equal((await run(fbMatch, fallbackOk)).alreadyProcessed, false);
  assert.equal((await run(fbMatch, fallbackOk)).alreadyProcessed, true);
  assert.equal(fbMatch.db['users/u1'].walletBalance, 600);
  assert.equal(fbMatch.db['deposits/dep1'].status, 'Completed');
});

test('finalizeDeposit enforces WALLET_BALANCE_CAP_BDT inside transaction and flags without crediting', async () => {
  const fbCap = fakeFirebase();
  let rollbackCalls = 0;
  fbCap.fsRollback = async () => { rollbackCalls += 1; };
  fbCap.db['users/u1'].walletBalance = 499600;

  await assert.rejects(
    run(fbCap),
    (err) => err.statusCode === 409 && /maximum wallet balance/i.test(err.message)
  );
  assert.equal(rollbackCalls, 0);
  assert.equal(fbCap.db['users/u1'].walletBalance, 499600);
  assert.equal(fbCap.db['deposits/dep1'], undefined);
  assert.equal(fbCap.db['paymentWebhooks/mp_TX12345'], undefined);
  assert.equal(fbCap.db['paymentTransactions/dep1'].processed, false);
  assert.equal(fbCap.db['paymentTransactions/dep1'].status, 'Failed');
  assert.equal(fbCap.db['paymentTransactions/dep1'].flagged, true);
  assert.equal(fbCap.db['paymentTransactions/dep1'].flagReason, 'WALLET_BALANCE_CAP_EXCEEDED');

  // Exact cap boundary succeeds cleanly
  const fbExact = fakeFirebase();
  fbExact.db['users/u1'].walletBalance = 499500;
  assert.equal((await run(fbExact)).alreadyProcessed, false);
  assert.equal(fbExact.db['users/u1'].walletBalance, 500000);
  assert.equal(fbExact.db['deposits/dep1'].status, 'Completed');
});
