import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_ORDER_AMOUNT_BDT,
  WALLET_BALANCE_CAP_BDT,
  resolveServerPackageCatalog,
  validateAndPriceCartItems,
  validateOrderQuantitiesStrict,
  validateSubmittedItemPrices,
  validateSubmittedOrderTotals,
} from './emonpayLogic.js';

test('validateOrderQuantitiesStrict rejects zero, negative, fractional, and >10 quantities', () => {
  assert.equal(validateOrderQuantitiesStrict([]).valid, false);
  assert.equal(validateOrderQuantitiesStrict([{ productId: 'a', packageId: 'b', quantity: 0 }]).valid, false);
  assert.equal(validateOrderQuantitiesStrict([{ productId: 'a', packageId: 'b', quantity: -3 }]).valid, false);
  assert.equal(validateOrderQuantitiesStrict([{ productId: 'a', packageId: 'b', quantity: 1.5 }]).valid, false);
  assert.equal(validateOrderQuantitiesStrict([{ productId: 'a', packageId: 'b', quantity: 11 }]).valid, false);
  assert.equal(validateOrderQuantitiesStrict([{ productId: 'a', packageId: 'b', quantity: 'bad' }]).valid, false);

  assert.equal(validateOrderQuantitiesStrict([{ productId: 'a', packageId: 'b', quantity: 1 }]).valid, true);
  assert.equal(validateOrderQuantitiesStrict([{ productId: 'a', packageId: 'b', quantity: 10 }]).valid, true);
  assert.equal(validateOrderQuantitiesStrict([{ productId: 'a', packageId: 'b' }]).valid, true);
});

test('validateSubmittedItemPrices accepts omitted or exact prices and rejects tampered values', () => {
  const catalog = resolveServerPackageCatalog(
    {
      'ff-diamond-bd': {
        id: 'ff-diamond-bd',
        title: 'Free Fire Diamond (BD)',
        isActive: true,
        packages: [{ id: 'ff-115', label: '115 Diamond', priceBdt: 78, isActive: true }],
      },
    },
    []
  );

  const priced = validateAndPriceCartItems(
    [{ productId: 'ff-diamond-bd', packageId: 'ff-115', quantity: 2 }],
    catalog
  );
  assert.equal(priced.valid, true);
  assert.equal(priced.subtotalBdt, 156);

  // Normal client omits price fields
  assert.equal(
    validateSubmittedItemPrices(
      [{ productId: 'ff-diamond-bd', packageId: 'ff-115', quantity: 2 }],
      priced.pricedLines
    ).valid,
    true
  );

  // Exact price fields pass
  assert.equal(
    validateSubmittedItemPrices(
      [{ productId: 'ff-diamond-bd', packageId: 'ff-115', quantity: 2, unitPriceBdt: 78, amountBdt: 156 }],
      priced.pricedLines
    ).valid,
    true
  );

  // Tampered unitPriceBdt (lower, zero, negative, NaN)
  for (const badPrice of [1, 0, -50, 'free', 77]) {
    const res = validateSubmittedItemPrices(
      [{ productId: 'ff-diamond-bd', packageId: 'ff-115', quantity: 2, unitPriceBdt: badPrice }],
      priced.pricedLines
    );
    assert.equal(res.valid, false, `Expected unitPriceBdt=${String(badPrice)} to be rejected`);
  }

  // Tampered line amountBdt / priceBdt / price / lineSubtotalBdt
  assert.equal(
    validateSubmittedItemPrices(
      [{ productId: 'ff-diamond-bd', packageId: 'ff-115', quantity: 2, amountBdt: 10 }],
      priced.pricedLines
    ).valid,
    false
  );
  assert.equal(
    validateSubmittedItemPrices(
      [{ productId: 'ff-diamond-bd', packageId: 'ff-115', quantity: 2, priceBdt: 1 }],
      priced.pricedLines
    ).valid,
    false
  );
  assert.equal(
    validateSubmittedItemPrices(
      [{ productId: 'ff-diamond-bd', packageId: 'ff-115', quantity: 2, price: 1 }],
      priced.pricedLines
    ).valid,
    false
  );
  assert.equal(
    validateSubmittedItemPrices(
      [{ productId: 'ff-diamond-bd', packageId: 'ff-115', quantity: 2, lineSubtotalBdt: 50 }],
      priced.pricedLines
    ).valid,
    false
  );
});

test('validateSubmittedOrderTotals rejects tampered subtotal, total, and discount fields', () => {
  const expected = { subtotalBdt: 500, totalPayableBdt: 450, totalDiscountBdt: 50 };

  assert.equal(validateSubmittedOrderTotals({}, expected).valid, true);
  assert.equal(
    validateSubmittedOrderTotals(
      { subtotalBdt: 500, totalBdt: 450, totalDiscountBdt: 50 },
      expected
    ).valid,
    true
  );

  assert.equal(validateSubmittedOrderTotals({ subtotalBdt: 100 }, expected).valid, false);
  assert.equal(validateSubmittedOrderTotals({ totalBdt: 1 }, expected).valid, false);
  assert.equal(validateSubmittedOrderTotals({ totalPayableBdt: 0 }, expected).valid, false);
  assert.equal(validateSubmittedOrderTotals({ amountBdt: -10 }, expected).valid, false);
  assert.equal(validateSubmittedOrderTotals({ discountBdt: 500 }, expected).valid, false);
  assert.equal(validateSubmittedOrderTotals({ totalDiscountBdt: 400 }, expected).valid, false);
  assert.equal(validateSubmittedOrderTotals({ totalDiscountBdt: -5 }, expected).valid, false);
});

test('MAX_ORDER_AMOUNT_BDT and WALLET_BALANCE_CAP_BDT align with firestore.rules', () => {
  assert.equal(MAX_ORDER_AMOUNT_BDT, 200000);
  assert.equal(WALLET_BALANCE_CAP_BDT, 500000);
});
