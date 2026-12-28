import test from 'node:test';
import assert from 'node:assert/strict';
import {
  allocateDiscountAcrossLines,
  buildMoynaPayCreatePayload,
  computeServerCouponDiscount,
  DEFAULT_CATALOG_PRICES,
  extractVerifyFields,
  extractWebhookOrderId,
  extractWebhookTransactionId,
  resolveServerPackageCatalog,
  validateAndPriceCartItems,
  validateMoynaPayVerifyResult,
} from './moynapayLogic.js';

test('resolveServerPackageCatalog merges RTDB games and rejects client price tampering', () => {
  const catalog = resolveServerPackageCatalog([
    {
      id: 'ff-diamond-bd',
      title: 'Free Fire Diamond (BD)',
      categoryLabel: 'Free Fire',
      isActive: true,
      packages: [
        { id: 'ff-115', label: '115 Diamond', priceBdt: 82, isActive: true, inStock: true },
      ],
    },
  ]);

  // Client claims unitPriceBdt: 1 instead of trusted 82
  const res = validateAndPriceCartItems(
    [
      {
        productId: 'ff-diamond-bd',
        packageId: 'ff-115',
        quantity: 2,
        unitPriceBdt: 1,
        playerUid: '2456789012',
      },
    ],
    catalog
  );

  assert.equal(res.valid, true);
  assert.equal(res.pricedLines[0].unitPriceBdt, 82);
  assert.equal(res.pricedLines[0].lineSubtotalBdt, 164);
  assert.equal(res.subtotalBdt, 164);
});

test('validateAndPriceCartItems falls back to DEFAULT_CATALOG_PRICES and blocks missing/inactive packages', () => {
  const catalog = resolveServerPackageCatalog();
  assert.ok(Boolean(catalog['ff-diamond-bd']));
  assert.equal(DEFAULT_CATALOG_PRICES['ff-diamond-bd'].packages['ff-25'].priceBdt, 24);

  const missing = validateAndPriceCartItems(
    [{ productId: 'ff-diamond-bd', packageId: 'non-existent', quantity: 1, playerUid: '123456' }],
    catalog
  );
  assert.equal(missing.valid, false);
});

test('computeServerCouponDiscount enforces limits and allocateDiscountAcrossLines distributes cents exactly', () => {
  const couponRes = computeServerCouponDiscount({
    couponDoc: {
      code: 'SAVE10',
      type: 'percent',
      value: 10,
      minOrderAmount: 100,
      maxDiscount: 50,
      perUserLimit: 1,
      usedCount: 0,
      active: true,
    },
    subtotalBdt: 300,
    userRedemptionCount: 0,
  });

  assert.equal(couponRes.valid, true);
  assert.equal(couponRes.discountBdt, 30);

  const allocated = allocateDiscountAcrossLines(
    [
      { productId: 'a', packageId: 'p1', quantity: 1, unitPriceBdt: 100, lineSubtotalBdt: 100 },
      { productId: 'b', packageId: 'p2', quantity: 1, unitPriceBdt: 200, lineSubtotalBdt: 200 },
    ],
    couponRes.discountBdt
  );
  assert.equal(allocated[0].discountBdt + allocated[1].discountBdt, 30);
  assert.equal(allocated[0].finalAmountBdt + allocated[1].finalAmountBdt, 270);
});

test('buildMoynaPayCreatePayload constructs expected MoynaPay endpoints and metadata', () => {
  const payload = buildMoynaPayCreatePayload({
    cusName: 'Rehan Gamer',
    cusEmail: 'rehan@example.com',
    amount: 395,
    orderId: 'ord_test_123',
    origin: 'https://jolditopup.pages.dev/',
  });

  assert.equal(payload.cus_name, 'Rehan Gamer');
  assert.equal(payload.cus_email, 'rehan@example.com');
  assert.equal(payload.amount, 395);
  assert.equal(payload.success_url, 'https://jolditopup.pages.dev/payment/success?orderId=ord_test_123');
  assert.equal(payload.cancel_url, 'https://jolditopup.pages.dev/checkout');
  assert.equal(payload.webhook_url, 'https://jolditopup.pages.dev/api/moynapay/webhook');
  assert.deepEqual(payload.metadata, { order_id: 'ord_test_123' });
});

test('validateMoynaPayVerifyResult accepts strictly COMPLETED with matching amount and rejects non-completed or tampered amounts', () => {
  const valid = validateMoynaPayVerifyResult(
    {
      data: {
        status: 'COMPLETED',
        transaction_id: 'MP-TXN-9988',
        amount: '395.00',
        metadata: { order_id: 'ord_123' },
      },
    },
    { expectedAmount: 395, expectedOrderId: 'ord_123' }
  );
  assert.equal(valid.ok, true);
  assert.equal(valid.transactionId, 'MP-TXN-9988');
  assert.equal(valid.paidAmount, 395);

  const pending = validateMoynaPayVerifyResult(
    { status: 'PENDING', transaction_id: 'MP-TXN-1', amount: 395, metadata: { order_id: 'ord_123' } },
    { expectedAmount: 395, expectedOrderId: 'ord_123' }
  );
  assert.equal(pending.ok, false);
  assert.equal(pending.reason, 'STATUS_NOT_COMPLETED');

  const wrongAmt = validateMoynaPayVerifyResult(
    { status: 'COMPLETED', transaction_id: 'MP-TXN-1', amount: 10, metadata: { order_id: 'ord_123' } },
    { expectedAmount: 395, expectedOrderId: 'ord_123' }
  );
  assert.equal(wrongAmt.ok, false);
  assert.equal(wrongAmt.reason, 'AMOUNT_MISMATCH');

  const wrongOrder = validateMoynaPayVerifyResult(
    { status: 'COMPLETED', transaction_id: 'MP-TXN-1', amount: 395, metadata: { order_id: 'ord_other' } },
    { expectedAmount: 395, expectedOrderId: 'ord_123' }
  );
  assert.equal(wrongOrder.ok, false);
  assert.equal(wrongOrder.reason, 'ORDER_ID_MISMATCH');
});

test('extractWebhookTransactionId, extractWebhookOrderId, and extractVerifyFields handle nested or flat payloads', () => {
  assert.equal(
    extractWebhookTransactionId({ data: { transaction_id: 'TX-551' } }),
    'TX-551'
  );
  assert.equal(
    extractWebhookOrderId({ metadata: { order_id: 'ord_abc' } }),
    'ord_abc'
  );
  const fields = extractVerifyFields({
    status: 'completed',
    trx_id: 'TX-9',
    paid_amount: 150,
    metadata: { orderId: 'ord_xyz' },
  });
  assert.equal(fields.status, 'COMPLETED');
  assert.equal(fields.transactionId, 'TX-9');
  assert.equal(fields.amount, 150);
  assert.equal(fields.orderId, 'ord_xyz');
});
