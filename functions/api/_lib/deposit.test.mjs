import test from 'node:test';
import assert from 'node:assert/strict';
import { finalizeMoynaPayTransaction } from './fulfillment.js';
import { validateDepositAmount } from './moynapayLogic.js';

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
const run = (fb, verifyResult = ok) => finalizeMoynaPayTransaction({ fb, env: {}, txnDocId: 'dep1', verifyResult });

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
