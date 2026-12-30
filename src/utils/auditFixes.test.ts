import test from 'node:test';
import assert from 'node:assert/strict';
import { isRefundableOrder } from './dashboardLogic';
import { shouldDiscardCart } from './cartLogic';

test('only paid orders are refundable', () => {
  for (const status of ['Pending', 'Failed', 'Cancelled'])
    assert.equal(isRefundableOrder({ status, paymentMethod: 'bkash' }), false);
  for (const status of ['Paid', 'Processing', 'Completed'])
    assert.equal(isRefundableOrder({ status, paymentMethod: 'wallet' }), true);
  assert.equal(isRefundableOrder({ status: 'Processing', paymentMethod: 'emonpay' }), false);
  assert.equal(isRefundableOrder({ status: 'Processing', paymentMethod: 'emonpay', paidAt: 1 }), true);
  assert.equal(isRefundableOrder({ status: 'Paid', paymentMethod: 'emonpay', paidAtMs: 1 }), true);
});

test('cart is discarded on logout or account switch', () => {
  assert.equal(shouldDiscardCart('a', null), true);
  assert.equal(shouldDiscardCart('a', 'b'), true);
  assert.equal(shouldDiscardCart('a', 'a'), false);
  assert.equal(shouldDiscardCart(null, 'b'), false);
});
