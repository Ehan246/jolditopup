import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWalletTransactions,
  canRequestRefund,
  filterOrdersBySearch,
  generateRefundNumber,
  generateTicketNumber,
  getDefaultUidForProduct,
  validateProfileForm,
  validateRefundReason,
  validateSupportTicket,
} from './dashboardLogic.ts';
import type { DepositRecord, OrderRecord, RefundRequest } from '../types/store.ts';

test('validateProfileForm validates name, optional BD phone, and numeric game UIDs', () => {
  assert.equal(validateProfileForm('A', '', '', '').valid, false);
  assert.equal(validateProfileForm('Rehan Ahmed', '017123', '', '').valid, false);
  assert.equal(validateProfileForm('Rehan Ahmed', '01712345678', 'abc', '').valid, false);
  assert.equal(
    validateProfileForm('Rehan Ahmed', '01712345678', '2448910532', '5129048811').valid,
    true
  );
  assert.equal(
    validateProfileForm('Rehan Ahmed', '+8801812345678', '', '').valid,
    true
  );
});

test('validateSupportTicket rejects short subject/message and accepts valid ticket', () => {
  assert.equal(validateSupportTicket('Hi', 'Valid description', '').valid, false);
  assert.equal(validateSupportTicket('Order Delay', 'abc', '').valid, false);
  assert.equal(
    validateSupportTicket(
      'Diamonds not received yet',
      'I paid via bKash for order JT-AB12CD 5 minutes ago.',
      'JT-AB12CD'
    ).valid,
    true
  );
});

test('generateTicketNumber matches blueprint alphanumeric format', () => {
  const ticket = generateTicketNumber(1734091234567);
  assert.match(ticket, /^TK-[A-Z0-9]{5}$/);
});

test('buildWalletTransactions merges deposits and wallet-paid orders sorted newest first', () => {
  const deposits: DepositRecord[] = [
    {
      id: 'd1',
      depositNumber: 'DP-10001',
      userId: 'u1',
      method: 'bkash',
      amountBdt: 500,
      senderNumber: '01711111111',
      trxId: 'TRX100',
      status: 'Completed',
      createdAtMs: 1000,
    },
  ];
  const orders: OrderRecord[] = [
    {
      id: 'o1',
      orderNumber: 'JT-10001',
      userId: 'u1',
      customerName: 'Rehan',
      productId: 'ff-diamond-bd',
      productTitle: 'Free Fire Diamond (BD)',
      packageId: 'ff-115',
      packageLabel: '115 Diamond',
      amountBdt: 85,
      playerUid: '2448910532',
      zoneId: '',
      paymentMethod: 'wallet',
      senderNumber: '',
      trxId: '',
      status: 'Completed',
      createdAtMs: 2000,
    },
    {
      id: 'o2',
      orderNumber: 'JT-10002',
      userId: 'u1',
      customerName: 'Rehan',
      productId: 'pubg-mobile-uc',
      productTitle: 'PUBG Mobile UC',
      packageId: 'pubg-60',
      packageLabel: '60 UC',
      amountBdt: 115,
      playerUid: '5129048811',
      zoneId: '',
      paymentMethod: 'bkash',
      senderNumber: '01711111111',
      trxId: 'TRX101',
      status: 'Completed',
      createdAtMs: 3000,
    },
  ];

  const txs = buildWalletTransactions(orders, deposits);
  assert.equal(txs.length, 2);
  assert.equal(txs[0].type, 'debit');
  assert.equal(txs[0].amountBdt, 85);
  assert.equal(txs[1].type, 'credit');
  assert.equal(txs[1].amountBdt, 500);
});

test('filterOrdersBySearch filters by status and Player ID or Order ID', () => {
  const orders: OrderRecord[] = [
    {
      id: 'o1',
      orderNumber: 'JT-AAA11',
      userId: 'u1',
      customerName: 'Rehan',
      productId: 'ff-diamond-bd',
      productTitle: 'Free Fire Diamond (BD)',
      packageId: 'ff-115',
      packageLabel: '115 Diamond',
      amountBdt: 85,
      playerUid: '2448910532',
      zoneId: '',
      paymentMethod: 'wallet',
      senderNumber: '',
      trxId: '',
      status: 'Completed',
      createdAtMs: 2000,
    },
    {
      id: 'o2',
      orderNumber: 'JT-BBB22',
      userId: 'u1',
      customerName: 'Rehan',
      productId: 'chatgpt-plus',
      productTitle: 'ChatGPT Plus',
      packageId: 'gpt-1m',
      packageLabel: '1 Month',
      amountBdt: 2250,
      playerUid: 'user@example.com',
      zoneId: '',
      paymentMethod: 'nagad',
      senderNumber: '01811111111',
      trxId: 'TRX9',
      status: 'Pending',
      createdAtMs: 3000,
    },
  ];

  assert.equal(filterOrdersBySearch(orders, 'all', '244891').length, 1);
  assert.equal(filterOrdersBySearch(orders, 'Pending', 'JT-BBB').length, 1);
  assert.equal(filterOrdersBySearch(orders, 'Completed', 'JT-BBB').length, 0);
});

test('getDefaultUidForProduct returns saved Free Fire or PUBG UID when applicable', () => {
  assert.equal(
    getDefaultUidForProduct('ff-diamond-bd', '2448910532', '5129048811'),
    '2448910532'
  );
  assert.equal(
    getDefaultUidForProduct('pubg-mobile-uc', '2448910532', '5129048811'),
    '5129048811'
  );
  assert.equal(
    getDefaultUidForProduct('chatgpt-plus', '2448910532', '5129048811'),
    ''
  );
});

test('generateRefundNumber, validateRefundReason, and canRequestRefund enforce refund eligibility', () => {
  assert.match(generateRefundNumber(1734091234567), /^RF-[A-Z0-9]{5}$/);
  assert.equal(validateRefundReason('ab').valid, false);
  assert.equal(validateRefundReason('x'.repeat(501)).valid, false);
  assert.equal(validateRefundReason('Diamonds not delivered after 15 mins').valid, true);

  const completedOrder: OrderRecord = {
    id: 'ord_1',
    orderNumber: 'JT-10001',
    userId: 'u1',
    customerName: 'Rehan',
    productId: 'ff-diamond-bd',
    productTitle: 'Free Fire',
    packageId: 'ff-115',
    packageLabel: '115 Diamond',
    amountBdt: 85,
    playerUid: '2448910532',
    zoneId: '',
    paymentMethod: 'bkash',
    senderNumber: '01711111111',
    trxId: 'TX1',
    status: 'Completed',
    createdAtMs: 1000,
  };
  const cancelledOrder: OrderRecord = { ...completedOrder, id: 'ord_2', status: 'Cancelled' };
  const pendingRefund: RefundRequest = {
    id: 'ref_ord_1',
    requestNumber: 'RF-12345',
    orderId: 'ord_1',
    orderNumber: 'JT-10001',
    userId: 'u1',
    customerName: 'Rehan',
    productTitle: 'Free Fire',
    packageLabel: '115 Diamond',
    amountBdt: 85,
    reason: 'Not received',
    status: 'Pending',
    createdAtMs: 2000,
  };

  assert.equal(canRequestRefund(completedOrder), true);
  assert.equal(canRequestRefund(cancelledOrder), false);
  assert.equal(canRequestRefund(completedOrder, pendingRefund), false);
});

test('buildWalletTransactions includes Approved refunds as credit entries and ignores Pending/Rejected refunds', () => {
  const refunds: RefundRequest[] = [
    {
      id: 'ref_1',
      requestNumber: 'RF-AAA11',
      orderId: 'o1',
      orderNumber: 'JT-10001',
      userId: 'u1',
      customerName: 'Rehan',
      productTitle: 'Free Fire',
      packageLabel: '115 Diamond',
      amountBdt: 85,
      reason: 'Not delivered',
      status: 'Approved',
      resolvedAtMs: 5000,
      createdAtMs: 4000,
    },
    {
      id: 'ref_2',
      requestNumber: 'RF-BBB22',
      orderId: 'o2',
      orderNumber: 'JT-10002',
      userId: 'u1',
      customerName: 'Rehan',
      productTitle: 'PUBG',
      packageLabel: '60 UC',
      amountBdt: 115,
      reason: 'Wrong ID',
      status: 'Pending',
      createdAtMs: 6000,
    },
  ];
  const txs = buildWalletTransactions([], [], refunds);
  assert.equal(txs.length, 1);
  assert.equal(txs[0].type, 'credit');
  assert.equal(txs[0].amountBdt, 85);
  assert.equal(txs[0].status, 'Refunded');
  assert.equal(txs[0].referenceNumber, 'RF-AAA11');
});
