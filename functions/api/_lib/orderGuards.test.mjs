import test from 'node:test';
import assert from 'node:assert/strict';
import { activeManualMethodIds, maintenanceError, trxIdUsedBefore, trxKey } from './orderGuards.js';

test('only active, real manual methods are accepted', () => {
  const ids = activeManualMethodIds([
    { id: 'bkash', name: 'bKash' },
    { id: 'nagad', name: 'Nagad', active: false },
    { id: 'wallet', name: 'Wallet', type: 'wallet' },
    { name: 'Bank Transfer', type: 'bank' },
  ]);
  assert.deepEqual([...ids], ['bkash', 'bank-transfer']);
  assert.equal(activeManualMethodIds(null).size, 0);
});

test('maintenance flag blocks orders', async () => {
  const fb = (v) => ({ rtdbGet: async () => v });
  assert.ok(await maintenanceError(fb({ enabled: true })));
  assert.equal(await maintenanceError(fb({ enabled: false })), '');
  assert.equal(await maintenanceError(fb(null)), '');
  const asUser = (admin) => ({ ...fb({ enabled: true }), isUserAdmin: async () => admin });
  assert.equal(await maintenanceError(asUser(true), { uid: 'a' }), '');
  assert.ok(await maintenanceError(asUser(false), { uid: 'b' }));
});

test('TrxID matching ignores case and spacing', async () => {
  assert.equal(trxKey(' ab-12 cd '), 'AB12CD');
  const fb = { fsRunQuery: async (q) => (q.where.fieldFilter.value.stringValue === 'AB12' ? [{}] : []) };
  assert.equal(await trxIdUsedBefore(fb, 'ab12'), true);
  assert.equal(await trxIdUsedBefore(fb, 'zz99'), false);
});
