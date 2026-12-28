import test from 'node:test';
import assert from 'node:assert/strict';
import {
  allocateDiscountAcrossLines,
  buildEmonPayCreatePayload,
  computeServerCouponDiscount,
  DEFAULT_CATALOG_PRICES,
  extractCreateTransactionId,
  extractVerifyFields,
  extractWebhookOrderId,
  extractWebhookTransactionId,
  maskCustomerName,
  resolveRealCustomerName,
  resolveServerPackageCatalog,
  summarizeVerifyPayload,
  validateAndPriceCartItems,
  validateEmonPayVerifyResult,
} from './emonpayLogic.js';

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

test('buildEmonPayCreatePayload constructs expected EmonPay endpoints and metadata', () => {
  const payload = buildEmonPayCreatePayload({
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
  assert.equal(payload.webhook_url, 'https://jolditopup.pages.dev/api/emonpay/webhook');
  assert.deepEqual(payload.metadata, { order_id: 'ord_test_123' });
});

test('validateEmonPayVerifyResult accepts strictly COMPLETED with matching amount and rejects non-completed or tampered amounts', () => {
  const valid = validateEmonPayVerifyResult(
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

  const pending = validateEmonPayVerifyResult(
    { status: 'PENDING', transaction_id: 'MP-TXN-1', amount: 395, metadata: { order_id: 'ord_123' } },
    { expectedAmount: 395, expectedOrderId: 'ord_123' }
  );
  assert.equal(pending.ok, false);
  assert.equal(pending.reason, 'STATUS_NOT_COMPLETED');

  const wrongAmt = validateEmonPayVerifyResult(
    { status: 'COMPLETED', transaction_id: 'MP-TXN-1', amount: 10, metadata: { order_id: 'ord_123' } },
    { expectedAmount: 395, expectedOrderId: 'ord_123' }
  );
  assert.equal(wrongAmt.ok, false);
  assert.equal(wrongAmt.reason, 'AMOUNT_MISMATCH');

  const wrongOrder = validateEmonPayVerifyResult(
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

test('extractVerifyFields parses JSON-stringified metadata and alternate order reference field names', () => {
  const jsonMeta = extractVerifyFields({
    data: {
      status: 'COMPLETED',
      transaction_id: 'IKMLQA475072',
      amount: 200,
      metadata: JSON.stringify({ order_id: 'dep_json_1' }),
    },
  });
  assert.equal(jsonMeta.orderId, 'dep_json_1');
  assert.equal(jsonMeta.orderIdSource, 'metadata.order_id');
  assert.equal(jsonMeta.metadataType, 'json-string');

  for (const [payload, expectedSource] of [
    [{ status: 'COMPLETED', transaction_id: 'TX1', amount: 100, orderId: 'dep_a' }, 'orderId'],
    [{ status: 'COMPLETED', transaction_id: 'TX1', amount: 100, cus_order_id: 'dep_a' }, 'cus_order_id'],
    [{ status: 'COMPLETED', transaction_id: 'TX1', amount: 100, data: { ref: 'dep_a' } }, 'data.ref'],
    [{ status: 'COMPLETED', transaction_id: 'TX1', amount: 100, data: { invoice_id: 'dep_a' } }, 'data.invoice_id'],
  ]) {
    const parsed = extractVerifyFields(payload);
    assert.equal(parsed.orderId, 'dep_a');
    assert.equal(parsed.orderIdSource, expectedSource);
  }

  // invoice_id matching transaction_id is ignored as an order ref so safe fallback can run
  const sameInvoiceAndTxn = extractVerifyFields({
    data: { status: 'COMPLETED', transaction_id: 'INV-99', invoice_id: 'INV-99', amount: 100 },
  });
  assert.equal(sameInvoiceAndTxn.orderId, '');
  assert.equal(sameInvoiceAndTxn.orderIdSource, '');
});

test('validateEmonPayVerifyResult safely falls back only when order ref is omitted and stored create-time txnId + amount + status all match', () => {
  const noOrderPayload = {
    data: {
      status: 'COMPLETED',
      transaction_id: 'IKMLQA475072',
      amount: 500,
    },
  };

  // Fallback disabled -> rejects
  const strict = validateEmonPayVerifyResult(noOrderPayload, {
    expectedAmount: 500,
    expectedOrderId: 'dep_1798475071667_ge2szfg',
  });
  assert.equal(strict.ok, false);
  assert.equal(strict.reason, 'ORDER_ID_MISMATCH');

  // Fallback enabled with matching stored txnId -> succeeds with flag
  const okFallback = validateEmonPayVerifyResult(noOrderPayload, {
    expectedAmount: 500,
    expectedOrderId: 'dep_1798475071667_ge2szfg',
    expectedTransactionId: 'IKMLQA475072',
    allowMissingOrderIdFallback: true,
  });
  assert.equal(okFallback.ok, true);
  assert.equal(okFallback.usedOrderIdFallback, true);
  assert.equal(okFallback.orderId, 'dep_1798475071667_ge2szfg');

  // Fallback enabled without stored txnId -> rejects
  const noStored = validateEmonPayVerifyResult(noOrderPayload, {
    expectedAmount: 500,
    expectedOrderId: 'dep_1798475071667_ge2szfg',
    expectedTransactionId: '',
    allowMissingOrderIdFallback: true,
  });
  assert.equal(noStored.ok, false);
  assert.equal(noStored.reason, 'MISSING_ORDER_ID_NO_STORED_TXN');

  // Fallback enabled with mismatched stored txnId -> rejects
  const wrongTxn = validateEmonPayVerifyResult(noOrderPayload, {
    expectedAmount: 500,
    expectedOrderId: 'dep_1798475071667_ge2szfg',
    expectedTransactionId: 'OTHER_TXN',
    allowMissingOrderIdFallback: true,
  });
  assert.equal(wrongTxn.ok, false);
  assert.equal(wrongTxn.reason, 'TRANSACTION_ID_MISMATCH');

  // Explicit mismatched order_id ALWAYS rejects even with fallback enabled and matching txnId
  const explicitMismatch = validateEmonPayVerifyResult(
    {
      data: {
        status: 'COMPLETED',
        transaction_id: 'IKMLQA475072',
        amount: 500,
        metadata: { order_id: 'dep_someone_else' },
      },
    },
    {
      expectedAmount: 500,
      expectedOrderId: 'dep_1798475071667_ge2szfg',
      expectedTransactionId: 'IKMLQA475072',
      allowMissingOrderIdFallback: true,
    }
  );
  assert.equal(explicitMismatch.ok, false);
  assert.equal(explicitMismatch.reason, 'ORDER_ID_MISMATCH');
});

test('extractCreateTransactionId and summarizeVerifyPayload expose safe metadata without PII', () => {
  assert.equal(extractCreateTransactionId({ data: { payment_id: 'PAY-123' } }), 'PAY-123');
  assert.equal(extractCreateTransactionId({ transaction_id: 'TX-456' }), 'TX-456');

  const summary = summarizeVerifyPayload({
    data: {
      status: 'COMPLETED',
      amount: 250,
      transaction_id: 'TX-1',
      cus_email: 'secret@example.com',
      metadata: { order_id: 'dep_1' },
    },
  });
  assert.equal(summary.status, 'COMPLETED');
  assert.equal(summary.amount, 250);
  assert.equal(summary.hasOrderId, true);
  assert.equal(summary.orderIdSource, 'metadata.order_id');
  assert.equal(summary.metadataFields, 'order_id');
  assert.equal(JSON.stringify(summary).includes('secret@example.com'), false);
});

test('maskCustomerName and resolveRealCustomerName avoid Us** truncation and prefer real names', () => {
  assert.equal(resolveRealCustomerName('User', '', 'Raisa Khan'), 'Raisa Khan');
  assert.equal(resolveRealCustomerName('', 'Gamer', 'Customer'), 'Customer');
  assert.equal(maskCustomerName('Raisa Khan'), 'Raisa K.');
  assert.equal(maskCustomerName('Rehan'), 'Rehan');
  assert.equal(maskCustomerName('Al'), 'Al');
  assert.equal(maskCustomerName('User'), 'Customer');
  assert.equal(maskCustomerName('   '), 'Customer');
});
