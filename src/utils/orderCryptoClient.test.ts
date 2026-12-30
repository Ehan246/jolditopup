import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REDACTED_CART_PLACEHOLDER,
  hasSensitiveOrderDetails,
  isSensitiveOrderDetailKey,
  redactCartStateForPersistence,
  redactOrderDetails,
} from './cartLogic';
import { extractCartItemOrderDisplay } from './checkoutLogic';
import type { CartState } from '../types/store';

test('redactCartStateForPersistence strips plaintext passwords without mutating React state', () => {
  const originalState: CartState = {
    couponCode: 'SAVE10',
    updatedAtMs: Date.now(),
    items: [
      {
        id: 'item-1',
        productId: 'ff',
        productTitle: 'Free Fire',
        categoryLabel: 'Game Top-Up',
        deliverySpeed: 'Instant',
        accentFrom: '#111',
        accentTo: '#222',
        iconKey: 'diamond',
        packageId: 'pkg-1',
        packageLabel: '100 Diamonds',
        unitPriceBdt: 100,
        quantity: 1,
        playerUid: 'Custom Account',
        zoneId: '',
        orderDetails: {
          'Account Type': 'Facebook',
          Email: 'player@example.com',
          Password: 'MyRealPassword!42',
          'Backup Code': '998877',
          'Referral Code': 'FRIEND5',
        },
        addedAtMs: Date.now(),
      },
    ],
  };

  const persisted = redactCartStateForPersistence(originalState);

  // Persisted copy must NOT contain plaintext password or backup code
  const serialized = JSON.stringify(persisted);
  assert.equal(serialized.includes('MyRealPassword!42'), false);
  assert.equal(serialized.includes('998877'), false);
  assert.equal(persisted.items[0].orderDetails?.Password, REDACTED_CART_PLACEHOLDER);
  assert.equal(persisted.items[0].orderDetails?.['Backup Code'], REDACTED_CART_PLACEHOLDER);
  assert.equal(persisted.items[0].orderDetails?.['Referral Code'], 'FRIEND5');
  assert.equal(persisted.items[0].orderDetails?.Email, 'player@example.com');

  // Original in-memory React state stays untouched for same-session checkout
  assert.equal(originalState.items[0].orderDetails?.Password, 'MyRealPassword!42');
  assert.equal(hasSensitiveOrderDetails(originalState.items[0].orderDetails), true);
  assert.equal(hasSensitiveOrderDetails(persisted.items[0].orderDetails), false);
});

test('extractCartItemOrderDisplay masks passwords and prompts re-entry for redacted values', () => {
  const displayLive = extractCartItemOrderDisplay({
    id: 'item-live',
    productId: 'ea',
    productTitle: 'EA FC',
    categoryLabel: 'Game Top-Up',
    deliverySpeed: 'Instant',
    accentFrom: '#111',
    accentTo: '#222',
    iconKey: 'diamond',
    packageId: 'pkg-1',
    packageLabel: '500 Points',
    unitPriceBdt: 500,
    quantity: 1,
    playerUid: 'Custom Account',
    zoneId: '',
    orderDetails: {
      'Account Type': 'EA',
      'EA Password': 'SecretValue',
      '2FA Code': '123456',
    },
    addedAtMs: Date.now(),
  });

  assert.equal(displayLive.accountDetails.includes('SecretValue'), false);
  assert.equal(displayLive.accountDetails.includes('123456'), false);
  assert.equal(displayLive.accountDetails.includes('••••••••'), true);

  const redactedDetails = redactOrderDetails({
    'Account Type': 'EA',
    'EA Password': 'SecretValue',
  });
  const displayReloaded = extractCartItemOrderDisplay({
    id: 'item-reloaded',
    productId: 'ea',
    productTitle: 'EA FC',
    categoryLabel: 'Game Top-Up',
    deliverySpeed: 'Instant',
    accentFrom: '#111',
    accentTo: '#222',
    iconKey: 'diamond',
    packageId: 'pkg-1',
    packageLabel: '500 Points',
    unitPriceBdt: 500,
    quantity: 1,
    playerUid: 'Custom Account',
    zoneId: '',
    orderDetails: redactedDetails,
    addedAtMs: Date.now(),
  });

  assert.equal(displayReloaded.accountDetails.includes('Re-enter required'), true);
  assert.equal(isSensitiveOrderDetailKey('Coupon Code'), false);
});
