import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatOrderCredentialsForClipboard,
  formatOrderDetailsForClipboard,
} from './orderCopyFormat';
import type { OrderRecord } from '../types/store';

const baseOrder: OrderRecord = {
  id: 'ord_1',
  orderNumber: 'JT-2026-1001',
  userId: 'user_1',
  userEmail: 'buyer@example.com',
  customerName: 'Raisa Khan',
  productId: 'ff',
  productTitle: 'Free Fire',
  packageId: 'pkg_1',
  packageLabel: '520 Diamonds',
  amountBdt: 420,
  playerUid: '123456789',
  zoneId: '101',
  paymentMethod: 'bkash',
  senderNumber: '01700000000',
  trxId: 'TRX998877',
  status: 'Processing',
  orderDetails: {
    'Account Type': 'Facebook',
    Email: 'fb@example.com',
    Password: '[ENCRYPTED]',
  },
  orderDetailsEncrypted: 'encrypted-blob',
  createdAtMs: Date.now(),
};

test('formatOrderDetailsForClipboard masks encrypted password when decryptedValues omitted', () => {
  const text = formatOrderDetailsForClipboard({
    order: baseOrder,
    maskUnavailableSecrets: true,
  });

  assert.match(text, /Order ID: #JT-2026-1001/);
  assert.match(text, /Customer Name: Raisa Khan/);
  assert.match(text, /Game & Package: Free Fire — 520 Diamonds/);
  assert.match(text, /Player ID: 123456789 \(Zone: 101\)/);
  assert.match(text, /Account Type: Facebook/);
  assert.match(text, /Email: fb@example\.com/);
  assert.match(text, /Password: ••••••••/);
  assert.match(text, /Payment Method: bKash/);
  assert.match(text, /TrxID: TRX998877/);
  assert.match(text, /Status: Processing/);
  assert.equal(text.includes('[ENCRYPTED]'), false);
});

test('formatOrderDetailsForClipboard injects decrypted password only when provided at copy time', () => {
  const text = formatOrderDetailsForClipboard({
    order: baseOrder,
    decryptedValues: { Password: 'RealPassword#123' },
  });

  assert.match(text, /Password: RealPassword#123/);
});

test('formatOrderDetailsForClipboard displays [Purged] for purged credentials', () => {
  const text = formatOrderDetailsForClipboard({
    order: {
      ...baseOrder,
      orderDetailsEncrypted: undefined,
      orderDetails: {
        'Account Type': 'Google',
        Email: 'g@example.com',
        Password: '[PURGED]',
      },
    },
  });

  assert.match(text, /Password: \[Purged\]/);
});

test('formatOrderCredentialsForClipboard copies only Account Type, Email, and decrypted Password', () => {
  const order: OrderRecord = {
    ...baseOrder,
    orderDetails: {
      'Select Account Type': 'Activision',
      Email: 'ashikk121@gmail.com',
      Password: '[ENCRYPTED]',
      Server: 'Asia',
    },
  };

  const text = formatOrderCredentialsForClipboard({
    order,
    decryptedValues: { 'ord_1::Password': 'Secret@99' },
  });

  assert.equal(
    text,
    'Account Type: Activision\nEmail: ashikk121@gmail.com\nPassword: Secret@99'
  );
  assert.equal(text.includes('Order ID'), false);
  assert.equal(text.includes('Amount'), false);
  assert.equal(text.includes('TrxID'), false);
  assert.equal(text.includes('Status'), false);
  assert.equal(text.includes('Server'), false);
});

test('formatOrderCredentialsForClipboard handles purged and unavailable passwords cleanly', () => {
  const purgedText = formatOrderCredentialsForClipboard({
    order: {
      ...baseOrder,
      orderDetailsEncrypted: undefined,
      orderDetails: {
        'Select Account Type': 'Activision',
        Email: 'ashikk121@gmail.com',
        Password: '[PURGED]',
      },
    },
  });
  assert.equal(
    purgedText,
    'Account Type: Activision\nEmail: ashikk121@gmail.com\nPassword: [PURGED]'
  );

  const unavailableText = formatOrderCredentialsForClipboard({
    order: baseOrder,
    decryptErrors: { 'ord_1::Password': 'Key missing' },
  });
  assert.equal(
    unavailableText,
    'Account Type: Facebook\nEmail: fb@example.com\nPassword: [Unavailable]'
  );
});
