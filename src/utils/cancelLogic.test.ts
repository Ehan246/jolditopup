import test from 'node:test';
import assert from 'node:assert/strict';
import { planCancellation } from './cancelLogic';

const wallet = { status: 'Pending', paymentMethod: 'wallet', amountBdt: 110, couponCode: 'X' };

test('wallet order is refunded once', () => {
  assert.deepEqual(planCancellation(wallet), { refundBdt: 110, releaseCoupon: true });
  assert.equal(planCancellation({ ...wallet, status: 'Cancelled' }).refundBdt, 0);
  assert.equal(planCancellation({ ...wallet, walletRefundedAt: 1 }).refundBdt, 0);
  assert.equal(planCancellation(wallet, 'Approved').refundBdt, 0);
});

test('manual and EmonPay orders are not auto-refunded', () => {
  for (const paymentMethod of ['bkash', 'emonpay']) {
    assert.deepEqual(planCancellation({ ...wallet, paymentMethod }), {
      refundBdt: 0,
      releaseCoupon: false,
    });
  }
});
