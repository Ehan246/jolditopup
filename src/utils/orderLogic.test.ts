import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { User } from 'firebase/auth';
import { WalletView } from '../components/WalletView';
import { CATALOG_PRODUCTS } from '../data/catalog';
import { getEmptyUserProfile } from '../services/storeService';
import {
  calculateOrderTotal,
  computeWalletDeduction,
  filterProducts,
  formatBdt,
  generateDepositNumber,
  generateOrderNumber,
  isBrokenFeedAlias,
  isPlaceholderCustomerName,
  maskCustomerName,
  resolveFeedCustomerAlias,
  resolveRealCustomerName,
  selectLatestCompletedFeedItems,
  selectLatestFeedItems,
  validateDepositInput,
  validateMinOrderAmount,
  validatePayment,
  validatePlayerInput,
} from './orderLogic';
import { getActiveSortedDepositMethods } from './paymentGatewayUtils';

test('validatePlayerInput validates Free Fire UID digits strictly', () => {
  const ff = CATALOG_PRODUCTS.find((p) => p.id === 'ff-diamond-bd')!;
  assert.equal(validatePlayerInput(ff, '').valid, false);
  assert.equal(validatePlayerInput(ff, 'abc12345').valid, false);
  assert.equal(validatePlayerInput(ff, '123').valid, false);
  assert.equal(validatePlayerInput(ff, '2481950312').valid, true);
});

test('validatePlayerInput enforces Zone ID for MLBB', () => {
  const ml = CATALOG_PRODUCTS.find((p) => p.id === 'mobile-legends')!;
  assert.equal(validatePlayerInput(ml, '48291042', '').valid, false);
  assert.equal(validatePlayerInput(ml, '48291042', '2094').valid, true);
});

test('validatePlayerInput enforces 11-digit BD phone for telecom', () => {
  const gp = CATALOG_PRODUCTS.find((p) => p.id === 'gp-internet-minute')!;
  assert.equal(validatePlayerInput(gp, '0171234567').valid, false);
  assert.equal(validatePlayerInput(gp, '01712345678').valid, true);
});

test('validatePayment handles wallet balance and MFS / QR / Bank Transfer TrxID checks', () => {
  assert.equal(validatePayment('wallet', 155, 100, '', '').valid, false);
  assert.equal(validatePayment('wallet', 155, 200, '', '').valid, true);
  assert.equal(validatePayment('bkash', 155, 0, '0171234567', 'TRX123').valid, false);
  assert.equal(validatePayment('bkash', 155, 0, '01712345678', 'ab').valid, false);
  assert.equal(validatePayment('bkash', 155, 0, '01712345678', 'BK89A210').valid, true);
  assert.equal(validatePayment('bkash-personal', 155, 0, '01712345678', 'BK89A210', 'mfs').valid, true);
  assert.equal(validatePayment('custom-mfs-slug', 155, 0, '12345678901', 'BK89A210', 'mfs').valid, false);
  assert.equal(validatePayment('bangla_qr', 155, 0, '01712345678', 'QR99210').valid, true);
  assert.equal(validatePayment('bangla_qr', 155, 0, '123', 'QR99210').valid, false);
  assert.equal(validatePayment('custom-qr', 155, 0, '01712345678', 'QR99210', 'qr').valid, true);
  assert.equal(validatePayment('bank_transfer', 155, 0, '1403892014001', 'NPSB1234').valid, true);
  assert.equal(validatePayment('custom-bank-brac', 155, 0, '1501204920193', 'BRAC1234', 'bank').valid, true);
  assert.equal(validatePayment('bank_transfer', 155, 0, '12', 'NPSB1234').valid, false);
});

test('validateDepositInput rejects out-of-range amounts, custom minimums, and invalid TrxID, and handles bank/qr', () => {
  assert.equal(validateDepositInput(5, '01712345678', 'TRX999').valid, false);
  assert.equal(validateDepositInput(60000, '01712345678', 'TRX999').valid, false);
  assert.equal(validateDepositInput(500, '01712345678', 'TRX9991').valid, true);
  assert.equal(validateDepositInput(50, '01712345678', 'TRX9991', 100).valid, false);
  assert.equal(validateDepositInput(100, '01712345678', 'TRX9991', 100).valid, true);
  assert.equal(validateDepositInput(500, '1403892014001', 'NPSB9912', 10, 'bank').valid, true);
  assert.equal(validateDepositInput(500, '123', 'NPSB9912', 10, 'bank').valid, false);
  assert.equal(validateDepositInput(30000, '01712345678', 'TRX9991', 100, 'mfs', 25000).valid, false);
  assert.equal(validateDepositInput(80000, '1403892014001', 'NPSB9912', 500, 'bank', 100000).valid, true);
});

test('computeWalletDeduction deducts cleanly and blocks insufficient funds', () => {
  assert.deepEqual(computeWalletDeduction(1200, 410), { ok: true, nextBalance: 790 });
  assert.deepEqual(computeWalletDeduction(410, 410), { ok: true, nextBalance: 0 });
  assert.equal(computeWalletDeduction(200, 410).ok, false);
  assert.equal(computeWalletDeduction(500, -10).ok, false);
});

test('WalletView excludes wallet channel from Add Money methods and renders dynamic MFS channels', () => {
  const sampleUser = {
    uid: 'user-unverified-1',
    email: 'ramim12@gmail.com',
    emailVerified: false,
    displayName: 'Ramim',
  } as unknown as User;

  const html = renderToStaticMarkup(
    React.createElement(WalletView, {
      user: sampleUser,
      walletBalance: 500,
      mfsChannels: [
        {
          id: 'wallet',
          name: 'Wallet',
          accountType: 'wallet',
          merchantNumber: '',
          colorClass: 'bg-violet-700 text-white',
          badgeText: 'WL',
          isActive: true,
        },
        {
          id: 'bkash-personal',
          name: 'bKash Personal',
          accountType: 'JoldiTopUp',
          merchantNumber: '01719466129',
          colorClass: 'bg-violet-700 text-white',
          badgeText: 'bK',
          isActive: true,
        },
      ],
      orders: [],
      deposits: [],
      onDepositCompleted: () => {},
    })
  );
  assert.match(html, /Add Money to Wallet/);
  assert.match(html, /bKash Personal/);
  assert.match(html, /01719466129/);
  assert.doesNotMatch(html, />WL</);
});

test('getActiveSortedDepositMethods filters inactive methods and sorts by order ascending', () => {
  const sorted = getActiveSortedDepositMethods([
    {
      id: 'dep-rocket',
      name: 'Rocket',
      type: 'Rocket',
      logoUrl: '',
      number: '017984402107',
      accountName: 'JoldiTopUp',
      instructions: 'Send money',
      shortDescription: 'Rocket',
      minAmount: 200,
      maxAmount: 25000,
      active: true,
      order: 3,
    },
    {
      id: 'dep-inactive',
      name: 'Upay Disabled',
      type: 'Upay',
      logoUrl: '',
      number: '01900000000',
      accountName: 'Disabled',
      instructions: 'Off',
      shortDescription: 'Off',
      minAmount: 100,
      maxAmount: 10000,
      active: false,
      order: 0,
    },
    {
      id: 'dep-bkash',
      name: 'bKash Personal',
      type: 'bKash',
      logoUrl: '',
      number: '01798440210',
      accountName: 'JoldiTopUp Digital',
      instructions: 'Send money',
      shortDescription: 'Instant bKash',
      minAmount: 100,
      maxAmount: 25000,
      active: true,
      order: 1,
    },
  ]);

  assert.deepEqual(
    sorted.map((m) => m.id),
    ['dep-bkash', 'dep-rocket']
  );
});

test('WalletView renders RTDB depositMethods sorted by order with dark theme cards and skeleton state', () => {
  const sampleUser = {
    uid: 'user-deposit-1',
    email: 'gamer@jolditopup.com',
    emailVerified: true,
    displayName: 'Gamer',
  } as unknown as User;

  const methods = [
    {
      id: 'dep-nagad',
      name: 'Nagad Personal',
      type: 'Nagad',
      logoUrl: '',
      number: '01845331902',
      accountName: 'JoldiTopUp Nagad',
      instructions: 'Send Money to Nagad',
      shortDescription: '24/7 Nagad Instant Deposit',
      minAmount: 150,
      maxAmount: 30000,
      active: true,
      order: 2,
    },
    {
      id: 'dep-bkash',
      name: 'bKash Personal',
      type: 'bKash',
      logoUrl: '',
      number: '01798440210',
      accountName: 'JoldiTopUp Digital',
      instructions: 'Send Money exact amount',
      shortDescription: 'Instant bKash Send Money',
      minAmount: 100,
      maxAmount: 25000,
      active: true,
      order: 1,
    },
    {
      id: 'dep-hidden',
      name: 'Hidden Gateway',
      type: 'Bank',
      logoUrl: '',
      number: '999999999',
      accountName: 'Hidden',
      instructions: 'Hidden',
      shortDescription: 'Hidden',
      minAmount: 500,
      maxAmount: 100000,
      active: false,
      order: 0,
    },
  ];

  const html = renderToStaticMarkup(
    React.createElement(WalletView, {
      user: sampleUser,
      walletBalance: 1250,
      depositMethods: methods,
      depositMethodsLoading: false,
      orders: [],
      deposits: [],
      onDepositCompleted: () => {},
    })
  );

  assert.match(html, /grid-cols-2 md:grid-cols-3 gap-3/);
  assert.match(html, /theme-card-selected ring-2 ring-\[var\(--primary-color\)\]/);
  assert.match(html, /line-clamp-2 break-words/);
  assert.match(html, /01798440210/);
  assert.match(html, /JoldiTopUp Digital/);
  assert.match(html, /৳100/);
  assert.match(html, /৳25,000/);
  assert.match(html, /Submit Deposit/);
  assert.doesNotMatch(html, /Hidden Gateway/);
  assert.ok(html.indexOf('bKash Personal') < html.indexOf('Nagad Personal'));

  const loadingHtml = renderToStaticMarkup(
    React.createElement(WalletView, {
      user: sampleUser,
      walletBalance: 1250,
      depositMethods: methods,
      depositMethodsLoading: true,
      orders: [],
      deposits: [],
      onDepositCompleted: () => {},
    })
  );
  assert.match(loadingHtml, /data-testid="deposit-methods-skeleton"/);
});

test('validateMinOrderAmount enforces configured minimum order amount', () => {
  assert.equal(validateMinOrderAmount(20, 50).valid, false);
  assert.equal(validateMinOrderAmount(50, 50).valid, true);
  assert.equal(validateMinOrderAmount(100, 50).valid, true);
});

test('calculateOrderTotal clamps quantity and multiplies package price', () => {
  const pkg = { id: 'ff-115', label: '115 Diamond', priceBdt: 78 };
  assert.equal(calculateOrderTotal(pkg, 1), 78);
  assert.equal(calculateOrderTotal(pkg, 3), 234);
  assert.equal(calculateOrderTotal(pkg, 0), 78);
});

test('filterProducts filters by dynamic category slug/name and searches across title and packages', () => {
  const ffItems = filterProducts(CATALOG_PRODUCTS, 'freefire', '');
  assert.ok(ffItems.length >= 5);
  assert.ok(ffItems.every((i) => i.category === 'freefire'));

  const customCats = [
    { id: 'freefire', name: 'Free Fire', slug: 'freefire', order: 0, isActive: true },
    { id: 'steam-cards', name: 'Steam Cards', slug: 'steam-cards', order: 1, isActive: true },
  ];
  const customCatalog = [
    ...CATALOG_PRODUCTS,
    {
      ...CATALOG_PRODUCTS[0],
      id: 'steam-wallet-us',
      slug: 'steam-wallet-us',
      title: 'Steam Wallet Code',
      category: 'steam-cards',
      categoryLabel: 'Steam Cards',
    },
  ];
  assert.equal(filterProducts(customCatalog, 'steam-cards', '', customCats).length, 1);
  assert.equal(filterProducts(customCatalog, 'Steam Cards', '', customCats).length, 1);

  const pubgSearch = filterProducts(customCatalog, 'all', 'pubg', customCats);
  assert.equal(pubgSearch.length, 1);
  assert.equal(pubgSearch[0].id, 'pubg-mobile-uc');

  const pkgSearch = filterProducts(customCatalog, 'all', 'Weekly Diamond Pass', customCats);
  assert.equal(pkgSearch[0]?.id, 'mobile-legends');
});

test('formatBdt and number generators format cleanly', () => {
  assert.equal(formatBdt(1250), '৳1,250');
  assert.match(generateOrderNumber(123456), /^JT-\d{5}$/);
  assert.match(generateDepositNumber(123456), /^DP-\d{5}$/);
});

test('selectLatestFeedItems preserves all live statuses, dedupes by orderId, sorts newest first, and limits count', () => {
  const items = [
    {
      id: 'feed-1',
      orderId: 'ord-1',
      customerAlias: 'A',
      productTitle: 'Free Fire',
      packageLabel: '115 Diamond',
      amountBdt: 78,
      status: 'Processing' as const,
      createdAtMs: 5000,
    },
    {
      id: 'feed-2',
      orderId: 'ord-2',
      customerAlias: 'B',
      productTitle: 'PUBG',
      packageLabel: '60 UC',
      amountBdt: 115,
      status: 'Completed' as const,
      createdAtMs: 2000,
    },
    {
      id: 'feed-2-dup',
      orderId: 'ord-2',
      customerAlias: 'B',
      productTitle: 'PUBG',
      packageLabel: '60 UC',
      amountBdt: 115,
      status: 'Completed' as const,
      createdAtMs: 2000,
    },
    {
      id: 'feed-3',
      orderId: 'ord-3',
      customerAlias: 'C',
      productTitle: 'MLBB',
      packageLabel: '86 Diamond',
      amountBdt: 175,
      status: 'Pending' as const,
      createdAtMs: 6000,
    },
    {
      id: 'feed-4',
      orderId: 'ord-4',
      customerAlias: 'D',
      productTitle: 'Steam',
      packageLabel: '$5 Card',
      amountBdt: 615,
      status: 'Completed' as const,
      createdAtMs: 4000,
    },
    {
      id: 'feed-5',
      orderId: 'ord-5',
      customerAlias: 'E',
      productTitle: 'Valorant',
      packageLabel: '475 VP',
      amountBdt: 540,
      status: 'Cancelled' as const,
      createdAtMs: 7000,
    },
    {
      id: 'feed-6',
      customerAlias: 'F',
      productTitle: 'Roblox',
      packageLabel: '400 Robux',
      amountBdt: 620,
      status: 'Completed' as const,
      createdAtMs: 3000,
    },
  ];

  const latestAll = selectLatestFeedItems(items, 5);
  assert.deepEqual(
    latestAll.map((i) => [i.id, i.status]),
    [
      ['feed-5', 'Cancelled'],
      ['feed-3', 'Pending'],
      ['feed-1', 'Processing'],
      ['feed-4', 'Completed'],
      ['feed-6', 'Completed'],
    ]
  );

  const selected = selectLatestCompletedFeedItems(items, 2);
  assert.equal(selected.length, 2);
  assert.deepEqual(
    selected.map((i) => i.id),
    ['feed-4', 'feed-6']
  );
  assert.ok(selected.every((i) => i.status === 'Completed'));
});

test('getEmptyUserProfile and maskCustomerName contain zero guest defaults or fake balances', () => {
  const emptyProfile = getEmptyUserProfile();
  assert.equal(emptyProfile.uid, '');
  assert.equal(emptyProfile.displayName, '');
  assert.equal(emptyProfile.walletBalance, 0);
  assert.equal(maskCustomerName('   '), 'Customer');
  assert.equal(maskCustomerName('Rehan Ahmed'), 'Rehan Ahmed');
});

test('customer name helpers detect placeholders/broken aliases and preserve real display names', () => {
  assert.equal(isPlaceholderCustomerName('User'), true);
  assert.equal(isPlaceholderCustomerName('Gamer'), true);
  assert.equal(isPlaceholderCustomerName('Customer'), true);
  assert.equal(isPlaceholderCustomerName('   '), true);
  assert.equal(isPlaceholderCustomerName('Raisa Khan'), false);

  assert.equal(isBrokenFeedAlias('User'), true);
  assert.equal(isBrokenFeedAlias('Us'), true);
  assert.equal(isBrokenFeedAlias('Us**'), true);
  assert.equal(isBrokenFeedAlias('Ra*** Kh**'), true);
  assert.equal(isBrokenFeedAlias('Raisa K.'), false);
  assert.equal(isBrokenFeedAlias('Raisa Khan'), false);

  assert.equal(
    resolveRealCustomerName('User', '   ', 'Raisa Khan', 'Fallback'),
    'Raisa Khan'
  );
  assert.equal(resolveRealCustomerName('Us**', 'Gamer', 'Customer'), 'Customer');

  assert.equal(resolveFeedCustomerAlias('User'), 'Customer');
  assert.equal(resolveFeedCustomerAlias('Us**'), 'Customer');
  assert.equal(resolveFeedCustomerAlias('Us'), 'Customer');
  assert.equal(resolveFeedCustomerAlias('Raisa K.'), 'Raisa K.');
  assert.equal(resolveFeedCustomerAlias('Rehan Ahmed'), 'Rehan Ahmed');
});

