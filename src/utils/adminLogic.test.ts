import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyWalletAdjustment,
  buildDailySalesSeries,
  computeAdminOverviewStats,
  filterAdminOrders,
  filterAdminRefunds,
  filterAdminUsers,
  getCachedAdminStatus,
  getFirstSelectablePackage,
  getVisibleCategoriesForStorefront,
  getVisibleStorefrontProducts,
  isAdminAccessAllowed,
  isRealtimeAdminSnapshotTrue,
  normalizeAccountOptionsGroup,
  normalizeCategoriesRtdb,
  normalizeCustomInputFields,
  normalizeRealtimeGames,
  normalizeSiteSettings,
  resolveRouteViewFromUrl,
  serializeCategoriesForRtdb,
  serializeGameForRtdb,
  serializePackagesForRtdb,
  slugifyCategoryName,
  validateAdminGameInput,
  validateAdminPackageInput,
  validateAdminRefundNote,
  validateBannerInput,
  validateCategoryInput,
  validateMfsChannelUpdate,
  validateSiteBrandingInput,
  validateWalletAdjustment,
} from './adminLogic.ts';
import type {
  DepositRecord,
  OrderRecord,
  RefundRequest,
  SiteSettings,
  StoreCategory,
  SupportTicket,
  TopupProduct,
  UserProfile,
} from '../types/store.ts';

test('isRealtimeAdminSnapshotTrue and isAdminAccessAllowed strictly require admins/{uid} === true', () => {
  assert.equal(isRealtimeAdminSnapshotTrue(true), true);
  assert.equal(isRealtimeAdminSnapshotTrue(false), false);
  assert.equal(isRealtimeAdminSnapshotTrue('true'), false);
  assert.equal(isRealtimeAdminSnapshotTrue(1), false);
  assert.equal(isRealtimeAdminSnapshotTrue(null), false);
  assert.equal(isRealtimeAdminSnapshotTrue(undefined), false);
  assert.equal(isRealtimeAdminSnapshotTrue({ role: 'admin' }), false);

  assert.equal(isAdminAccessAllowed(false, true), false);
  assert.equal(isAdminAccessAllowed(true, true), true);
  assert.equal(isAdminAccessAllowed(true, false), false);
  assert.equal(isAdminAccessAllowed(true, null), false);
  assert.equal(isAdminAccessAllowed(true, undefined), false);

  const cache = { uid_admin: true, uid_user: false };
  assert.equal(getCachedAdminStatus(cache, 'uid_admin'), true);
  assert.equal(getCachedAdminStatus(cache, 'uid_user'), false);
  assert.equal(getCachedAdminStatus(cache, 'uid_unknown'), undefined);
  assert.equal(getCachedAdminStatus(cache, null), undefined);
});

test('computeAdminOverviewStats computes Today/Week/Month sales excluding Cancelled orders', () => {
  const now = new Date('2026-12-13T14:00:00Z').getTime();
  const oneDay = 24 * 60 * 60 * 1000;
  const orders: OrderRecord[] = [
    {
      id: '1',
      orderNumber: 'JT-10001',
      userId: 'u1',
      userEmail: 'a@test.com',
      customerName: 'A',
      productId: 'ff-diamond-bd',
      productTitle: 'Free Fire',
      packageId: 'ff-115',
      packageLabel: '115 Diamond',
      amountBdt: 100,
      playerUid: '111111',
      zoneId: '',
      paymentMethod: 'bkash',
      senderNumber: '01700000000',
      trxId: 'TX1',
      status: 'Pending',
      createdAtMs: now - 60_000,
    },
    {
      id: '2',
      orderNumber: 'JT-10002',
      userId: 'u2',
      userEmail: 'b@test.com',
      customerName: 'B',
      productId: 'pubg-mobile-uc',
      productTitle: 'PUBG',
      packageId: 'uc-325',
      packageLabel: '325 UC',
      amountBdt: 500,
      playerUid: '222222',
      zoneId: '',
      paymentMethod: 'wallet',
      senderNumber: '',
      trxId: '',
      status: 'Completed',
      createdAtMs: now - 2 * oneDay,
    },
    {
      id: '3',
      orderNumber: 'JT-10003',
      userId: 'u3',
      customerName: 'C',
      productId: 'ff-diamond-bd',
      productTitle: 'Free Fire',
      packageId: 'ff-610',
      packageLabel: '610 Diamond',
      amountBdt: 999,
      playerUid: '333333',
      zoneId: '',
      paymentMethod: 'nagad',
      senderNumber: '01800000000',
      trxId: 'TX3',
      status: 'Cancelled',
      createdAtMs: now - 10_000,
    },
  ];
  const deposits: DepositRecord[] = [
    {
      id: 'd1',
      depositNumber: 'DP-10001',
      userId: 'u1',
      method: 'nagad',
      amountBdt: 300,
      senderNumber: '01800000001',
      trxId: 'DX1',
      status: 'Pending',
      createdAtMs: now,
    },
  ];
  const users: UserProfile[] = [
    { uid: 'u1', displayName: 'A', email: 'a@test.com', walletBalance: 0 },
    { uid: 'u2', displayName: 'B', email: 'b@test.com', walletBalance: 50 },
  ];
  const tickets: SupportTicket[] = [
    {
      id: 't1',
      ticketNumber: 'TK-12345',
      userId: 'u1',
      userName: 'A',
      userEmail: 'a@test.com',
      category: 'Order Issue',
      orderNumber: 'JT-10001',
      subject: 'Help',
      message: 'Where is my diamond?',
      status: 'Open',
      createdAtMs: now,
    },
  ];

  const stats = computeAdminOverviewStats(orders, deposits, users, tickets, now);
  assert.equal(stats.todaySalesBdt, 100);
  assert.equal(stats.weekSalesBdt, 600);
  assert.equal(stats.monthSalesBdt, 600);
  assert.equal(stats.pendingOrdersCount, 1);
  assert.equal(stats.totalUsersCount, 2);
  assert.equal(stats.pendingPaymentsCount, 2);
  assert.equal(stats.openTicketsCount, 1);
});

test('buildDailySalesSeries returns requested day count with chronological buckets', () => {
  const now = new Date('2026-12-13T12:00:00Z').getTime();
  const series = buildDailySalesSeries([], 7, now);
  assert.equal(series.length, 7);
  assert.equal(series[6].salesBdt, 0);
});

test('filterAdminOrders matches Player ID, TrxID, and User Email', () => {
  const orders: OrderRecord[] = [
    {
      id: '1',
      orderNumber: 'JT-11111',
      userId: 'u1',
      userEmail: 'rahim@example.com',
      customerName: 'Rahim',
      productId: 'ff-diamond-bd',
      productTitle: 'Free Fire',
      packageId: 'ff-115',
      packageLabel: '115 Diamond',
      amountBdt: 78,
      playerUid: '2448910532',
      zoneId: '',
      paymentMethod: 'bkash',
      senderNumber: '01711111111',
      trxId: 'BK9988ZZ',
      status: 'Pending',
      createdAtMs: 1000,
    },
  ];
  assert.equal(filterAdminOrders(orders, 'all', 'BK9988ZZ').length, 1);
  assert.equal(filterAdminOrders(orders, 'all', 'rahim@example.com').length, 1);
  assert.equal(filterAdminOrders(orders, 'all', '2448910532').length, 1);
  assert.equal(filterAdminOrders(orders, 'Completed', '2448910532').length, 0);
});

test('filterAdminUsers searches by name, email, and phone', () => {
  const users: UserProfile[] = [
    {
      uid: 'u1',
      displayName: 'Karim Mia',
      email: 'karim@bd.com',
      phone: '01799887766',
      walletBalance: 100,
    },
  ];
  assert.equal(filterAdminUsers(users, 'karim@bd').length, 1);
  assert.equal(filterAdminUsers(users, '01799').length, 1);
  assert.equal(filterAdminUsers(users, 'nobody').length, 0);
});

test('catalog, wallet adjustment, and MFS validation enforce bounds cleanly', () => {
  assert.equal(
    validateAdminGameInput('Valorant VP', 'Riot Games', 'https://example.com/a.jpg').valid,
    true
  );
  assert.equal(
    validateAdminGameInput('Valorant VP', 'Riot Games', 'javascript:alert(1)').valid,
    false
  );
  assert.equal(
    validateAdminPackageInput('475 VP', 490, '475 VP', 'https://res.cloudinary.com/llejx9eu/image/upload/c_fill,w_64,h_64/v1/icon.png').valid,
    true
  );
  assert.equal(
    validateAdminPackageInput('475 VP', 490, '475 VP', 'javascript:alert(1)').valid,
    false
  );
  assert.equal(validateAdminPackageInput('X', 0, '').valid, false);
  assert.equal(validateWalletAdjustment(200, 'subtract', 250).valid, false);
  assert.equal(applyWalletAdjustment(200, 'add', 300), 500);
  assert.equal(applyWalletAdjustment(200, 'subtract', 50), 150);
  assert.equal(validateMfsChannelUpdate('01798-440210', 'Merchant').valid, true);
});

test('getVisibleStorefrontProducts hides disabled games and disabled packages', () => {
  const products: TopupProduct[] = [
    {
      id: 'g1',
      slug: 'g1',
      title: 'Game One',
      subtitle: 'Sub',
      category: 'games',
      categoryLabel: 'Games',
      deliverySpeed: 'Instant',
      inputKind: 'uid',
      inputLabel: 'UID',
      inputPlaceholder: '123',
      accentFrom: '#111',
      accentTo: '#222',
      iconKey: 'gamepad',
      isActive: true,
      instructions: [],
      packages: [
        { id: 'p1', label: 'Pack 1', priceBdt: 50, isActive: true, inStock: true },
        { id: 'p2', label: 'Pack 2', priceBdt: 100, isActive: false },
      ],
    },
    {
      id: 'g2',
      slug: 'g2',
      title: 'Hidden Game',
      subtitle: 'Sub',
      category: 'games',
      categoryLabel: 'Games',
      deliverySpeed: 'Instant',
      inputKind: 'uid',
      inputLabel: 'UID',
      inputPlaceholder: '123',
      accentFrom: '#111',
      accentTo: '#222',
      iconKey: 'gamepad',
      isActive: false,
      instructions: [],
      packages: [{ id: 'p3', label: 'Pack 3', priceBdt: 75, isActive: true }],
    },
  ];
  const visible = getVisibleStorefrontProducts(products);
  assert.equal(visible.length, 1);
  assert.equal(visible[0].packages.length, 1);
  assert.equal(visible[0].packages[0].id, 'p1');
});

test('site branding and banner validation reject unsafe URLs and allow valid inputs', () => {
  assert.equal(
    validateSiteBrandingInput('JoldiTopUp Store', 'https://cdn.example.com/fav.png').valid,
    true
  );
  assert.equal(validateSiteBrandingInput('A', '').valid, false);
  assert.equal(
    validateSiteBrandingInput('JoldiTopUp', 'javascript:alert(1)').valid,
    false
  );
  assert.equal(
    validateBannerInput('https://cdn.example.com/banner.jpg', 'ff-diamond-bd', 'Promo').valid,
    true
  );
  assert.equal(
    validateBannerInput('/src/assets/images/hero.jpg', 'https://example.com').valid,
    true
  );
  assert.equal(validateBannerInput('', '').valid, false);
  assert.equal(
    validateBannerInput('https://cdn.example.com/b.jpg', 'javascript:evil()').valid,
    false
  );
});

test('normalizeSiteSettings & normalizeRealtimeGames sanitize RTDB snapshots and preserve stock flags', () => {
  const defaults: SiteSettings = {
    siteTitle: 'Default Title',
    logoUrl: '',
    faviconUrl: '',
    banners: [
      { id: 'def', imageUrl: '/src/assets/images/def.jpg', title: 'Default' },
    ],
  };

  const normalizedSettings = normalizeSiteSettings(
    {
      siteTitle: 'Custom Gaming Store',
      faviconUrl: 'javascript:bad()',
      banners: {
        '0': {
          id: 'b1',
          imageUrl: 'https://example.com/banner1.jpg',
          redirectLink: 'javascript:xss()',
          title: 'Flash Event',
        },
        '1': {
          id: 'b2',
          imageUrl: 'data:text/html,<script>',
        },
      },
    },
    defaults
  );
  assert.equal(normalizedSettings.siteTitle, 'Custom Gaming Store');
  assert.equal(normalizedSettings.faviconUrl, '');
  assert.equal(normalizedSettings.banners.length, 1);
  assert.equal(normalizedSettings.banners[0].redirectLink, undefined);

  const sampleProduct: TopupProduct = {
    id: 'ff-diamond-bd',
    slug: 'ff-diamond-bd',
    title: 'Free Fire BD',
    subtitle: 'Instant',
    category: 'freefire',
    categoryLabel: 'Free Fire',
    deliverySpeed: '~10s',
    inputKind: 'uid',
    inputLabel: 'Player UID',
    inputPlaceholder: '123',
    accentFrom: '#111',
    accentTo: '#222',
    iconKey: 'diamond',
    isActive: true,
    instructions: ['Step 1'],
    packages: [
      {
        id: 'p-oos',
        label: '100 Diamonds',
        priceBdt: 85,
        popular: true,
        inStock: false,
        imageUrl: 'https://res.cloudinary.com/llejx9eu/image/upload/c_fill,w_64,h_64/v1/diamond.png',
      },
      { id: 'p-ok', label: '240 Diamonds', priceBdt: 165, inStock: true },
    ],
  };

  const serialized = serializeGameForRtdb(sampleProduct, 0);
  assert.equal('undefined' in serialized, false);

  const parsedGames = normalizeRealtimeGames({
    'ff-diamond-bd': serialized,
  });
  assert.equal(parsedGames.length, 1);
  assert.equal(parsedGames[0].packages[0].inStock, false);
  assert.equal(
    parsedGames[0].packages[0].imageUrl,
    'https://res.cloudinary.com/llejx9eu/image/upload/c_fill,w_64,h_64/v1/diamond.png'
  );
  assert.equal(parsedGames[0].packages[1].inStock, true);
  assert.equal(parsedGames[0].packages[1].imageUrl, undefined);

  const firstPkg = getFirstSelectablePackage(parsedGames[0]);
  assert.equal(firstPkg?.id, 'p-ok');
});

test('filterAdminRefunds, validateAdminRefundNote, and pendingRefundsCount work accurately', () => {
  const refunds: RefundRequest[] = [
    {
      id: 'ref_1',
      requestNumber: 'RF-10001',
      orderId: 'ord_1',
      orderNumber: 'JT-10001',
      userId: 'u1',
      userEmail: 'rahim@bd.com',
      customerName: 'Rahim',
      productTitle: 'Free Fire',
      packageLabel: '115 Diamond',
      amountBdt: 85,
      reason: 'Diamonds not received',
      status: 'Pending',
      createdAtMs: 1000,
    },
    {
      id: 'ref_2',
      requestNumber: 'RF-10002',
      orderId: 'ord_2',
      orderNumber: 'JT-10002',
      userId: 'u2',
      userEmail: 'karim@bd.com',
      customerName: 'Karim',
      productTitle: 'PUBG Mobile',
      packageLabel: '60 UC',
      amountBdt: 115,
      reason: 'Wrong server',
      status: 'Approved',
      createdAtMs: 2000,
    },
  ];

  assert.equal(filterAdminRefunds(refunds, 'Pending', '').length, 1);
  assert.equal(filterAdminRefunds(refunds, 'all', 'JT-10002').length, 1);
  assert.equal(filterAdminRefunds(refunds, 'Approved', 'rahim').length, 0);
  assert.equal(validateAdminRefundNote('Verified and credited').valid, true);
  assert.equal(validateAdminRefundNote('a'.repeat(501)).valid, false);

  const stats = computeAdminOverviewStats([], [], [], [], Date.now(), refunds);
  assert.equal(stats.pendingRefundsCount, 1);
});

import {
  DEFAULT_FOOTER_SETTINGS,
  DEFAULT_PAYMENT_GATEWAY_CONFIG,
  DEFAULT_POPUP_SETTINGS,
  DEFAULT_SUPPORT_SETTINGS,
  validateAutomatedGatewayInput,
  validateFooterSettingsInput,
  validatePopupSettingsInput,
  validateSupportSettingsInput,
} from './adminLogic.ts';

test('branding, popup, footer, support, and automated gateway validators and normalizers work cleanly', () => {
  assert.equal(
    validateSiteBrandingInput('JoldiTopUp', 'https://cdn.example.com/fav.png', 'https://cdn.example.com/logo.png').valid,
    true
  );
  assert.equal(
    validateSiteBrandingInput('JoldiTopUp', '', 'javascript:alert(1)').valid,
    false
  );

  assert.equal(
    validatePopupSettingsInput({
      ...DEFAULT_POPUP_SETTINGS,
      isEnabled: true,
      title: 'Eid Offer!',
      message: '10% extra bonus diamonds on wallet top-ups.',
      ctaLink: 'ff-diamond-bd',
    }).valid,
    true
  );
  assert.equal(
    validatePopupSettingsInput({
      ...DEFAULT_POPUP_SETTINGS,
      isEnabled: true,
      title: 'A',
      message: 'Bad',
    }).valid,
    false
  );

  assert.equal(validateFooterSettingsInput(DEFAULT_FOOTER_SETTINGS).valid, true);
  assert.equal(
    validateFooterSettingsInput({
      ...DEFAULT_FOOTER_SETTINGS,
      popularLinks: [{ id: 'x', label: 'Bad Link', target: 'javascript:evil()' }],
    }).valid,
    false
  );

  assert.equal(validateSupportSettingsInput(DEFAULT_SUPPORT_SETTINGS).valid, true);
  assert.equal(
    validateSupportSettingsInput({
      ...DEFAULT_SUPPORT_SETTINGS,
      telegramUrl: 'javascript:bad()',
    }).valid,
    false
  );

  assert.equal(
    validateAutomatedGatewayInput({
      ...DEFAULT_PAYMENT_GATEWAY_CONFIG,
      sslcommerzEnabled: true,
      sslcommerzStoreId: '',
    }).valid,
    false
  );
  assert.equal(
    validateAutomatedGatewayInput({
      ...DEFAULT_PAYMENT_GATEWAY_CONFIG,
      sslcommerzEnabled: true,
      sslcommerzStoreId: 'joldi_live_123',
    }).valid,
    true
  );

  const normalized = normalizeSiteSettings(
    {
      siteTitle: 'JoldiTopUp Pro',
      logoUrl: 'https://res.cloudinary.com/llejx9eu/image/upload/v1/logo.png',
      popup: {
        isEnabled: true,
        title: 'Flash Bonus',
        message: 'Instant 10s delivery on all BD packs!',
        ctaLabel: 'Top Up',
        ctaLink: 'ff-diamond-bd',
      },
      footer: {
        siteDescription: 'Custom footer description',
        banglaNote: 'হেল্পের জন্য যোগাযোগ করুন।',
        popularLinks: [{ id: 'p1', label: 'Free Fire', target: 'ff-diamond-bd' }],
        supportLinks: [{ id: 's1', label: 'Orders', target: 'orders' }],
        helplineNumber: '+880 1800-123456',
        helplineTime: '24/7 Live',
        copyrightText: '© JoldiTopUp 2026',
      },
    },
    {
      siteTitle: 'Default',
      logoUrl: '',
      faviconUrl: '',
      banners: [],
    }
  );
  assert.equal(normalized.logoUrl, 'https://res.cloudinary.com/llejx9eu/image/upload/v1/logo.png');
  assert.equal(normalized.popup?.isEnabled, true);
  assert.equal(normalized.footer?.popularLinks.length, 1);
  assert.equal(normalized.footer?.helplineNumber, '+880 1800-123456');
});

import {
  DEFAULT_GENERAL_SETTINGS,
  formatCheckoutInstructions,
  resolveGameBadge,
  validateGeneralSettingsInput,
} from './adminLogic.ts';

test('General Settings validators, normalizer, badge resolution, and checkout formatting work cleanly', () => {
  assert.equal(validateGeneralSettingsInput(DEFAULT_GENERAL_SETTINGS).valid, true);

  assert.equal(
    validateGeneralSettingsInput({
      ...DEFAULT_GENERAL_SETTINGS,
      facebookUrl: 'javascript:alert(1)',
    }).valid,
    false
  );

  assert.equal(
    validateGeneralSettingsInput({
      ...DEFAULT_GENERAL_SETTINGS,
      telegramUrl: 'javascript:evil()',
    }).valid,
    false
  );

  assert.equal(
    validateGeneralSettingsInput({
      ...DEFAULT_GENERAL_SETTINGS,
      minOrderAmountBdt: 0,
    }).valid,
    false
  );

  assert.equal(
    validateGeneralSettingsInput({
      ...DEFAULT_GENERAL_SETTINGS,
      minWalletDepositBdt: 60000,
    }).valid,
    false
  );

  assert.equal(
    formatCheckoutInstructions('Send {amount} to {method} ({number}) now.', {
      amount: '৳155',
      method: 'bKash',
      number: '01798-440210',
    }),
    'Send ৳155 to bKash (01798-440210) now.'
  );

  assert.equal(
    resolveGameBadge(
      { id: 'ff-diamond-bd', badge: 'hot' },
      { ...DEFAULT_GENERAL_SETTINGS, showGameBadges: false }
    ),
    'none'
  );
  assert.equal(
    resolveGameBadge(
      { id: 'ff-diamond-bd', badge: 'none' },
      { ...DEFAULT_GENERAL_SETTINGS, showGameBadges: true, gameBadges: { 'ff-diamond-bd': 'new' } }
    ),
    'new'
  );

  const normalized = normalizeSiteSettings(
    {
      general: {
        heroTitle: 'Summer Flash Top-Up',
        heroSubtitle: 'Instant delivery 24/7.',
        heroCtaLabel: 'Order Now',
        checkoutInstructions: 'Pay {amount} via {method} to {number}.',
        orderSuccessMessage: 'Top-up queued!',
        orderErrorMessage: 'Check your details!',
        facebookUrl: 'javascript:bad()',
        whatsappNumber: '8801711112222',
        telegramUrl: 'https://t.me/custom_store',
        minOrderAmountBdt: 25,
        minWalletDepositBdt: 100,
        showGameBadges: false,
        gameBadges: {
          'ff-diamond-bd': 'hot',
          'bad-badge': 'invalid',
        },
      },
    },
    {
      siteTitle: 'Default',
      logoUrl: '',
      faviconUrl: '',
      banners: [],
    }
  );

  assert.equal(normalized.general?.heroTitle, 'Summer Flash Top-Up');
  assert.equal(normalized.general?.heroCtaLabel, 'Order Now');
  assert.equal(normalized.general?.facebookUrl, DEFAULT_GENERAL_SETTINGS.facebookUrl);
  assert.equal(normalized.general?.telegramUrl, 'https://t.me/custom_store');
  assert.equal(normalized.general?.minOrderAmountBdt, 25);
  assert.equal(normalized.general?.minWalletDepositBdt, 100);
  assert.equal(normalized.general?.showGameBadges, false);
  assert.equal(normalized.general?.gameBadges['ff-diamond-bd'], 'hot');
  assert.equal(normalized.general?.gameBadges['bad-badge'], undefined);
});

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AdminOrdersSection } from '../components/admin/AdminOrdersSection.tsx';
import {
  buildRefundedOrderIdSet,
  computeOrderStatusCounts,
  countActiveOrderFilters,
  DEFAULT_ADMIN_ORDER_FILTERS,
  extractOrderGameOptions,
  filterAndSortAdminOrders,
  paginateItems,
  parseLocalDateRangeBounds,
  resolveEffectiveOrderStatus,
} from './adminLogic.ts';

test('comprehensive admin order filtering, status counts (with Refunded), date ranges, sorting, and pagination work accurately', () => {
  const now = new Date(2026, 11, 14, 15, 0, 0).getTime(); // Dec 14, 2026 15:00 local
  const oneDay = 24 * 60 * 60 * 1000;

  const sampleOrders: OrderRecord[] = [
    {
      id: 'o1',
      orderNumber: 'JT-10001',
      userId: 'u1',
      userEmail: 'alice@bd.com',
      customerName: 'Alice',
      productId: 'ff-diamond-bd',
      productTitle: 'Free Fire Diamond (BD)',
      packageId: 'ff-115',
      packageLabel: '115 Diamond',
      amountBdt: 78,
      playerUid: '2481950312',
      zoneId: '',
      paymentMethod: 'bkash',
      senderNumber: '01711111111',
      trxId: 'BK111AAA',
      status: 'Pending',
      createdAtMs: now - 30 * 60 * 1000, // Today
    },
    {
      id: 'o2',
      orderNumber: 'JT-10002',
      userId: 'u2',
      userEmail: 'bob@bd.com',
      customerName: 'Bob',
      productId: 'pubg-mobile-uc',
      productTitle: 'PUBG Mobile UC',
      packageId: 'uc-660',
      packageLabel: '660 UC',
      amountBdt: 1150,
      playerUid: '5190238411',
      zoneId: '',
      paymentMethod: 'nagad',
      senderNumber: '01822222222',
      trxId: 'NG222BBB',
      status: 'Completed',
      createdAtMs: now - 3 * oneDay, // Last 7 days & This month
    },
    {
      id: 'o3',
      orderNumber: 'JT-10003',
      userId: 'u3',
      userEmail: 'carol@bd.com',
      customerName: 'Carol',
      productId: 'ff-diamond-bd',
      productTitle: 'Free Fire Diamond (BD)',
      packageId: 'ff-610',
      packageLabel: '610 Diamond',
      amountBdt: 395,
      playerUid: '8889990001',
      zoneId: '',
      paymentMethod: 'rocket',
      senderNumber: '01933333333',
      trxId: 'RK333CCC',
      status: 'Cancelled', // Refunded via approved refund request
      createdAtMs: now - 10 * oneDay, // This month (Dec 4)
    },
    {
      id: 'o4',
      orderNumber: 'JT-10004',
      userId: 'u4',
      userEmail: 'dan@bd.com',
      customerName: 'Dan',
      productId: 'mobile-legends',
      productTitle: 'Mobile Legends',
      packageId: 'ml-257',
      packageLabel: '257 Diamonds',
      amountBdt: 420,
      playerUid: '48291042',
      zoneId: '2094',
      paymentMethod: 'wallet',
      senderNumber: '',
      trxId: '',
      status: 'Processing',
      createdAtMs: new Date(2026, 10, 20, 12, 0, 0).getTime(), // Previous month (Nov 20)
    },
  ];

  const refunds: RefundRequest[] = [
    {
      id: 'ref_o3',
      requestNumber: 'RF-10003',
      orderId: 'o3',
      orderNumber: 'JT-10003',
      userId: 'u3',
      userEmail: 'carol@bd.com',
      customerName: 'Carol',
      productTitle: 'Free Fire Diamond (BD)',
      packageLabel: '610 Diamond',
      amountBdt: 395,
      reason: 'Wrong UID',
      status: 'Approved',
      createdAtMs: now - 9 * oneDay,
    },
  ];

  const refundedIds = buildRefundedOrderIdSet(refunds);
  assert.equal(resolveEffectiveOrderStatus(sampleOrders[2], refundedIds), 'Refunded');
  assert.equal(resolveEffectiveOrderStatus(sampleOrders[0], refundedIds), 'Pending');

  const counts = computeOrderStatusCounts(sampleOrders, refundedIds);
  assert.deepEqual(counts, {
    all: 4,
    Pending: 1,
    Paid: 0,
    Processing: 1,
    Completed: 1,
    Failed: 0,
    Cancelled: 0,
    Refunded: 1,
  });

  // Filter by Refunded tab
  assert.deepEqual(
    filterAndSortAdminOrders(
      sampleOrders,
      { ...DEFAULT_ADMIN_ORDER_FILTERS, status: 'Refunded' },
      refundedIds,
      now
    ).map((o) => o.id),
    ['o3']
  );

  // Filter by Game + Payment Method
  assert.deepEqual(
    filterAndSortAdminOrders(
      sampleOrders,
      {
        ...DEFAULT_ADMIN_ORDER_FILTERS,
        productId: 'ff-diamond-bd',
        paymentMethod: 'rocket',
      },
      refundedIds,
      now
    ).map((o) => o.id),
    ['o3']
  );

  // Date range presets
  assert.deepEqual(
    filterAndSortAdminOrders(
      sampleOrders,
      { ...DEFAULT_ADMIN_ORDER_FILTERS, datePreset: 'today' },
      refundedIds,
      now
    ).map((o) => o.id),
    ['o1']
  );
  assert.deepEqual(
    filterAndSortAdminOrders(
      sampleOrders,
      { ...DEFAULT_ADMIN_ORDER_FILTERS, datePreset: 'last7' },
      refundedIds,
      now
    ).map((o) => o.id),
    ['o1', 'o2']
  );
  assert.deepEqual(
    filterAndSortAdminOrders(
      sampleOrders,
      { ...DEFAULT_ADMIN_ORDER_FILTERS, datePreset: 'month' },
      refundedIds,
      now
    ).map((o) => o.id),
    ['o1', 'o2', 'o3']
  );
  assert.deepEqual(
    filterAndSortAdminOrders(
      sampleOrders,
      {
        ...DEFAULT_ADMIN_ORDER_FILTERS,
        datePreset: 'custom',
        customStartDate: '2026-11-19',
        customEndDate: '2026-11-21',
      },
      refundedIds,
      now
    ).map((o) => o.id),
    ['o4']
  );

  // Local date range sanity check
  const todayBounds = parseLocalDateRangeBounds('today', '', '', now);
  assert.ok(todayBounds.startMs !== null && todayBounds.endMs !== null);
  assert.ok(todayBounds.startMs <= now && now <= todayBounds.endMs);

  // Search by Player ID, TrxID, Email
  assert.deepEqual(
    filterAndSortAdminOrders(
      sampleOrders,
      { ...DEFAULT_ADMIN_ORDER_FILTERS, searchQuery: 'NG222BBB' },
      refundedIds,
      now
    ).map((o) => o.id),
    ['o2']
  );
  assert.deepEqual(
    filterAndSortAdminOrders(
      sampleOrders,
      { ...DEFAULT_ADMIN_ORDER_FILTERS, searchQuery: 'dan@bd.com' },
      refundedIds,
      now
    ).map((o) => o.id),
    ['o4']
  );

  // Sorting: Oldest First & Highest Amount
  assert.deepEqual(
    filterAndSortAdminOrders(
      sampleOrders,
      { ...DEFAULT_ADMIN_ORDER_FILTERS, sortBy: 'oldest' },
      refundedIds,
      now
    ).map((o) => o.id),
    ['o4', 'o3', 'o2', 'o1']
  );
  assert.deepEqual(
    filterAndSortAdminOrders(
      sampleOrders,
      { ...DEFAULT_ADMIN_ORDER_FILTERS, sortBy: 'highest_amount' },
      refundedIds,
      now
    ).map((o) => o.id),
    ['o2', 'o4', 'o3', 'o1']
  );

  // Game options extraction & active filter count
  const gameOpts = extractOrderGameOptions(sampleOrders);
  assert.equal(gameOpts.length, 3);
  assert.equal(countActiveOrderFilters(DEFAULT_ADMIN_ORDER_FILTERS), 0);
  assert.equal(
    countActiveOrderFilters({
      ...DEFAULT_ADMIN_ORDER_FILTERS,
      status: 'Pending',
      paymentMethod: 'bkash',
      sortBy: 'highest_amount',
    }),
    3
  );

  // Pagination
  const many = Array.from({ length: 25 }, (_, i) => i + 1);
  const p2 = paginateItems(many, 2, 10);
  assert.equal(p2.totalPages, 3);
  assert.equal(p2.currentPage, 2);
  assert.equal(p2.startItem, 11);
  assert.equal(p2.endItem, 20);
  assert.deepEqual(p2.items, [11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
  const clamped = paginateItems(many, 99, 10);
  assert.equal(clamped.currentPage, 3);
  assert.deepEqual(clamped.items, [21, 22, 23, 24, 25]);

  // SSR render check for AdminOrdersSection dark theme + all controls
  const html = renderToStaticMarkup(
    React.createElement(AdminOrdersSection, {
      orders: sampleOrders,
      refundRequests: refunds,
      onUpdateStatus: async () => {},
    })
  );
  assert.match(html, /bg-\[var\(--card-bg-dark\)\]/);
  assert.match(html, /Refunded/);
  assert.match(html, /Clear Filters/);
  assert.match(html, /Highest Amount/);
  assert.match(html, /Last 7 Days/);
  assert.match(html, /orders-page-size/);
});

test('accountOptions and inputFields serialize and normalize cleanly across RTDB arrays and objects', () => {
  // Test normalizeAccountOptionsGroup with array format (user requirement 5)
  const arrayRaw = [
    {
      id: 'fb-choice',
      label: 'Facebook',
      fields: [
        { id: 'f1', label: 'Email', type: 'text', required: true },
        { id: 'f2', label: 'Password', type: 'password', required: true },
      ],
    },
    {
      id: 'activision-choice',
      label: 'Activision',
      fields: [
        { id: 'f3', label: 'Activision ID', type: 'text', required: true },
      ],
    },
  ];

  const normalizedFromArray = normalizeAccountOptionsGroup(
    arrayRaw,
    'Select Account Type',
    'Choose Account Method'
  );
  assert.ok(normalizedFromArray);
  assert.equal(normalizedFromArray.enabled, true);
  assert.equal(normalizedFromArray.groupLabel, 'Choose Account Method');
  assert.equal(normalizedFromArray.choices.length, 2);
  assert.equal(normalizedFromArray.choices[0].label, 'Facebook');
  assert.equal(normalizedFromArray.choices[0].fields.length, 2);
  assert.equal(normalizedFromArray.choices[0].fields[1].type, 'password');
  assert.equal(normalizedFromArray.choices[1].label, 'Activision');

  // Test object format
  const objRaw = {
    enabled: true,
    groupLabel: 'Login Method',
    choices: arrayRaw,
  };
  const normalizedFromObj = normalizeAccountOptionsGroup(objRaw);
  assert.ok(normalizedFromObj);
  assert.equal(normalizedFromObj.enabled, true);
  assert.equal(normalizedFromObj.groupLabel, 'Login Method');
  assert.equal(normalizedFromObj.choices.length, 2);

  // Test custom input fields
  const rawFields = [
    { id: 'custom-1', label: 'Server ID', type: 'number', required: true },
    {
      id: 'custom-2',
      label: 'Account Provider',
      type: 'radio',
      required: false,
      optionsString: 'Google, Facebook',
    },
  ];
  const normalizedFields = normalizeCustomInputFields(rawFields);
  assert.equal(normalizedFields.length, 2);
  assert.equal(normalizedFields[0].type, 'number');
  assert.equal(normalizedFields[1].type, 'radio');
  assert.equal(normalizedFields[1].optionsString, 'Google, Facebook');

  // Test serializeGameForRtdb
  const mockProduct: TopupProduct = {
    id: 'test-cod-mobile',
    slug: 'test-cod-mobile',
    title: 'Call of Duty Mobile',
    subtitle: 'Fast CP Delivery',
    category: 'games',
    categoryLabel: 'Shooter Games',
    deliverySpeed: '~10 Sec',
    inputKind: 'uid',
    inputLabel: 'Player UID',
    inputPlaceholder: 'Enter UID',
    accentFrom: '#4f46e5',
    accentTo: '#7c3aed',
    iconKey: 'gamepad',
    isActive: true,
    instructions: ['Select account type.'],
    packages: [
      {
        id: 'cp-80',
        label: '80 CP',
        priceBdt: 120,
        isActive: true,
      },
    ],
    inputFields: normalizedFields,
    accountOptions: normalizedFromArray,
  };

  const serialized = serializeGameForRtdb(mockProduct, 0);
  assert.ok(Array.isArray(serialized.accountOptions), 'accountOptions must be an array in RTDB payload');
  assert.equal((serialized.accountOptions as unknown[]).length, 2);
  assert.equal(serialized.accountOptionsGroupLabel, 'Choose Account Method');
  assert.equal(serialized.accountOptionsEnabled, true);
  assert.ok(Array.isArray(serialized.inputFields));
  assert.equal((serialized.inputFields as unknown[]).length, 2);

  // Test normalizeRealtimeGames with serialized payload
  const games = normalizeRealtimeGames({ [mockProduct.id]: serialized });
  assert.equal(games.length, 1);
  assert.equal(games[0].id, 'test-cod-mobile');
  assert.ok(games[0].accountOptions);
  assert.equal(games[0].accountOptions!.choices.length, 2);
  assert.equal(games[0].accountOptions!.choices[0].label, 'Facebook');
  assert.equal(games[0].accountOptions!.choices[0].fields.length, 2);
  assert.ok(games[0].inputFields);
  assert.equal(games[0].inputFields!.length, 2);
});

test('resolveRouteViewFromUrl and isAdminRouteView handle /admin and /admin-login routes cleanly', async () => {
  const { resolveRouteViewFromUrl, isAdminRouteView } = await import('./adminLogic.js');

  assert.equal(resolveRouteViewFromUrl('/admin', '', ''), 'admin');
  assert.equal(resolveRouteViewFromUrl('/admin/', '', ''), 'admin');
  assert.equal(resolveRouteViewFromUrl('/admin/orders', '', ''), 'admin');
  assert.equal(resolveRouteViewFromUrl('/admin-login', '', ''), 'admin-login');
  assert.equal(resolveRouteViewFromUrl('/admin-login/', '', ''), 'admin-login');
  assert.equal(resolveRouteViewFromUrl('/', '#admin', ''), 'admin');
  assert.equal(resolveRouteViewFromUrl('/', '#admin/banners', ''), 'admin');
  assert.equal(resolveRouteViewFromUrl('/', '#admin-login', ''), 'admin-login');
  assert.equal(resolveRouteViewFromUrl('/', '', '?view=admin'), 'admin');
  assert.equal(resolveRouteViewFromUrl('/', '', '?view=admin-login'), 'admin-login');
  assert.equal(resolveRouteViewFromUrl('/payment', '', ''), 'payment');
  assert.equal(resolveRouteViewFromUrl('/', '#payment', ''), 'payment');
  assert.equal(resolveRouteViewFromUrl('/', '', '?view=payment'), 'payment');
  assert.equal(resolveRouteViewFromUrl('/checkout', '', ''), 'checkout');
  assert.equal(resolveRouteViewFromUrl('/', '#checkout', ''), 'checkout');
  assert.equal(resolveRouteViewFromUrl('/cart', '', ''), 'cart');
  assert.equal(resolveRouteViewFromUrl('/', '', ''), 'home');

  assert.equal(isAdminRouteView('admin'), true);
  assert.equal(isAdminRouteView('admin-login'), true);
  assert.equal(isAdminRouteView('payment'), false);
  assert.equal(isAdminRouteView('home'), false);
});

import { MaintenanceView } from '../components/MaintenanceView.tsx';
import { AdminGeneralSettingsSection } from '../components/admin/AdminGeneralSettingsSection.tsx';
import { MaintenanceStatusBanner } from '../components/admin/MaintenanceStatusBanner.tsx';
import {
  DEFAULT_MAINTENANCE_SETTINGS,
  normalizeMaintenanceSettings,
  resolveMaintenanceGateState,
  validateMaintenanceSettingsInput,
} from './adminLogic.ts';

test('Maintenance Mode normalizer, validator, gate state resolver, and views work accurately', () => {
  // Missing node defaults to enabled: false
  const fromMissing = normalizeMaintenanceSettings(null);
  assert.equal(fromMissing.enabled, false);
  assert.equal(fromMissing.message, DEFAULT_MAINTENANCE_SETTINGS.message);
  assert.equal(fromMissing.estimatedReturn, '');

  // Bengali + English preservation and clamping
  const bnMsg = 'সার্ভার আপগ্রেডের কাজ চলছে। খুব শীঘ্রই ফিরে আসছি!';
  const normalized = normalizeMaintenanceSettings({
    enabled: true,
    message: bnMsg,
    estimatedReturn: 'Tonight 11:30 PM BST',
  });
  assert.equal(normalized.enabled, true);
  assert.equal(normalized.message, bnMsg);
  assert.equal(normalized.estimatedReturn, 'Tonight 11:30 PM BST');

  // Validation
  assert.equal(
    validateMaintenanceSettingsInput({
      enabled: true,
      message: '   ',
      estimatedReturn: '',
    }).valid,
    false
  );
  assert.equal(
    validateMaintenanceSettingsInput({
      enabled: true,
      message: 'a'.repeat(501),
      estimatedReturn: '',
    }).valid,
    false
  );
  assert.equal(
    validateMaintenanceSettingsInput({
      enabled: true,
      message: bnMsg,
      estimatedReturn: 'b'.repeat(121),
    }).valid,
    false
  );
  assert.equal(
    validateMaintenanceSettingsInput({
      enabled: true,
      message: bnMsg,
      estimatedReturn: '৩০ মিনিট পর',
    }).valid,
    true
  );

  // Gate state resolution
  assert.equal(
    resolveMaintenanceGateState({
      maintenanceLoading: true,
      maintenanceEnabled: false,
      isAdminRoute: false,
      authLoading: false,
      isAuthenticated: false,
      isAdmin: false,
      adminCheckLoading: false,
    }),
    'loading'
  );
  assert.equal(
    resolveMaintenanceGateState({
      maintenanceLoading: false,
      maintenanceEnabled: false,
      isAdminRoute: false,
      authLoading: true,
      isAuthenticated: false,
      isAdmin: false,
      adminCheckLoading: false,
    }),
    'allow'
  );
  assert.equal(
    resolveMaintenanceGateState({
      maintenanceLoading: false,
      maintenanceEnabled: true,
      isAdminRoute: false,
      authLoading: true,
      isAuthenticated: false,
      isAdmin: false,
      adminCheckLoading: true,
    }),
    'maintenance'
  );
  assert.equal(
    resolveMaintenanceGateState({
      maintenanceLoading: false,
      maintenanceEnabled: true,
      isAdminRoute: false,
      authLoading: false,
      isAuthenticated: true,
      isAdmin: false,
      adminCheckLoading: true,
    }),
    'maintenance'
  );
  assert.equal(
    resolveMaintenanceGateState({
      maintenanceLoading: false,
      maintenanceEnabled: true,
      isAdminRoute: false,
      authLoading: false,
      isAuthenticated: false,
      isAdmin: false,
      adminCheckLoading: false,
    }),
    'maintenance'
  );
  assert.equal(
    resolveMaintenanceGateState({
      maintenanceLoading: false,
      maintenanceEnabled: true,
      isAdminRoute: false,
      authLoading: false,
      isAuthenticated: true,
      isAdmin: false,
      adminCheckLoading: false,
    }),
    'maintenance'
  );
  assert.equal(
    resolveMaintenanceGateState({
      maintenanceLoading: false,
      maintenanceEnabled: true,
      isAdminRoute: false,
      authLoading: false,
      isAuthenticated: true,
      isAdmin: true,
      adminCheckLoading: false,
    }),
    'allow'
  );
  assert.equal(
    resolveMaintenanceGateState({
      maintenanceLoading: false,
      maintenanceEnabled: true,
      isAdminRoute: true,
      authLoading: false,
      isAuthenticated: false,
      isAdmin: false,
      adminCheckLoading: false,
    }),
    'allow'
  );

  // SSR markup check on MaintenanceView
  const maintenanceHtml = renderToStaticMarkup(
    React.createElement(MaintenanceView, {
      siteTitle: 'JoldiTopUp — Instant Gaming Store',
      logoUrl: 'https://cdn.example.com/logo.png',
      maintenance: {
        enabled: true,
        message: bnMsg,
        estimatedReturn: 'Tonight 11:30 PM BST',
      },
    })
  );
  assert.match(maintenanceHtml, /JoldiTopUp/);
  assert.match(maintenanceHtml, /https:\/\/cdn\.example\.com\/logo\.png/);
  assert.match(maintenanceHtml, /সার্ভার আপগ্রেডের কাজ চলছে/);
  assert.match(maintenanceHtml, /Tonight 11:30 PM BST/);
  assert.doesNotMatch(maintenanceHtml, /<a\s/);
  assert.doesNotMatch(maintenanceHtml, /Checkout/i);
  assert.doesNotMatch(maintenanceHtml, /Order Now/i);

  // SSR markup check on AdminGeneralSettingsSection Maintenance card
  const settingsHtml = renderToStaticMarkup(
    React.createElement(AdminGeneralSettingsSection, {
      maintenance: normalized,
      products: [],
      onSaveGeneral: async () => {},
      onSaveMaintenance: async () => {},
    })
  );
  assert.match(settingsHtml, /role="switch"/);
  assert.match(settingsHtml, /aria-checked="true"/);
  assert.match(settingsHtml, /Save Maintenance Settings/);
  assert.match(settingsHtml, /সার্ভার আপগ্রেডের কাজ চলছে/);

  // SSR markup check on MaintenanceStatusBanner quick-disable banner
  const bannerOnHtml = renderToStaticMarkup(
    React.createElement(MaintenanceStatusBanner, {
      enabled: true,
      disabling: false,
      onQuickDisable: () => {},
    })
  );
  assert.match(bannerOnHtml, /Maintenance Mode is ON/);
  assert.match(bannerOnHtml, /Turn Maintenance Mode OFF/);
  assert.match(bannerOnHtml, />OFF</);

  const bannerOffHtml = renderToStaticMarkup(
    React.createElement(MaintenanceStatusBanner, {
      enabled: false,
      disabling: false,
      onQuickDisable: () => {},
    })
  );
  assert.equal(bannerOffHtml, '');
});

import { HeroCarousel } from '../components/HeroCarousel.tsx';
import { LatestOrdersFeed } from '../components/LatestOrdersFeed.tsx';
import { MyOrdersView } from '../components/MyOrdersView.tsx';
import { ProductOrderView } from '../components/ProductOrderView.tsx';
import {
  AdminSectionLoadingSkeleton,
  SkeletonBanner,
  SkeletonCard,
  SkeletonRow,
  StorefrontLoadingSkeleton,
} from '../components/Skeletons.tsx';

test('Reusable dark loading skeletons render cleanly across storefront, product details, My Orders, Latest Orders, and Admin Orders', () => {
  // Primitives use dynamic theme-colour shimmer classes
  const bannerSk = renderToStaticMarkup(React.createElement(SkeletonBanner));
  assert.match(bannerSk, /bg-\[var\(--card-bg-dark\)\]/);
  assert.match(bannerSk, /theme-skeleton/);
  assert.match(bannerSk, /animate-pulse/);

  const gameCardSk = renderToStaticMarkup(
    React.createElement(SkeletonCard, { variant: 'game' })
  );
  assert.match(gameCardSk, /w-28 h-28/);
  assert.match(gameCardSk, /theme-skeleton/);
  assert.match(gameCardSk, /animate-pulse/);

  const pkgCardSk = renderToStaticMarkup(
    React.createElement(SkeletonCard, { variant: 'package' })
  );
  assert.match(pkgCardSk, /bg-\[var\(--card-bg-dark\)\]/);
  assert.match(pkgCardSk, /theme-skeleton/);

  const tableSk = renderToStaticMarkup(
    React.createElement(
      'table',
      null,
      React.createElement(
        'tbody',
        null,
        React.createElement(SkeletonRow, { variant: 'table', columns: 8 })
      )
    )
  );
  assert.equal((tableSk.match(/<td\b/g) ?? []).length, 8);
  assert.match(tableSk, /theme-skeleton/);
  assert.match(tableSk, /animate-pulse/);

  // Storefront full-screen loading skeleton (never blank white screen)
  const storefrontSk = renderToStaticMarkup(
    React.createElement(StorefrontLoadingSkeleton)
  );
  assert.match(storefrontSk, /bg-\[var\(--page-bg-dark\)\]/);
  assert.match(storefrontSk, /theme-skeleton/);
  assert.match(storefrontSk, /animate-pulse/);

  const adminSectionSk = renderToStaticMarkup(
    React.createElement(AdminSectionLoadingSkeleton)
  );
  assert.match(adminSectionSk, /bg-\[var\(--card-bg\)\]/);
  assert.match(adminSectionSk, /theme-skeleton/);

  // HeroCarousel loading state
  const heroLoadingHtml = renderToStaticMarkup(
    React.createElement(HeroCarousel, {
      slides: [],
      loading: true,
      onSelectProduct: () => {},
    })
  );
  assert.match(heroLoadingHtml, /Loading featured promotions/);
  assert.match(heroLoadingHtml, /theme-skeleton/);

  // LatestOrdersFeed loading state
  const feedLoadingHtml = renderToStaticMarkup(
    React.createElement(LatestOrdersFeed, {
      items: [],
      loading: true,
    })
  );
  assert.match(feedLoadingHtml, /Loading latest orders/);
  assert.match(feedLoadingHtml, /theme-skeleton/);
  assert.match(feedLoadingHtml, /animate-pulse/);

  const mockUser = {
    uid: 'user-test-1',
    displayName: 'Test Player',
    email: 'player@example.com',
  } as unknown as import('firebase/auth').User;

  // MyOrdersView loading state (authenticated)
  const myOrdersLoadingHtml = renderToStaticMarkup(
    React.createElement(MyOrdersView, {
      user: mockUser,
      orders: [],
      refundRequests: [],
      loading: true,
      isSignedIn: true,
      onBrowseStore: () => {},
      onRefundRequested: () => {},
    })
  );
  assert.match(myOrdersLoadingHtml, /bg-\[var\(--card-bg-dark\)\]/);
  assert.match(myOrdersLoadingHtml, /theme-skeleton/);
  assert.match(myOrdersLoadingHtml, /<tbody\b/);
  assert.match(myOrdersLoadingHtml, /animate-pulse/);

  // AdminOrdersSection loading state
  const adminOrdersLoadingHtml = renderToStaticMarkup(
    React.createElement(AdminOrdersSection, {
      orders: [],
      loading: true,
      onUpdateStatus: async () => {},
    })
  );
  assert.match(adminOrdersLoadingHtml, /Loading admin orders/);
  assert.match(adminOrdersLoadingHtml, /theme-skeleton/);
  assert.doesNotMatch(adminOrdersLoadingHtml, /No orders match your current filters/);

  // ProductOrderView initial package fetch state renders package skeletons (authenticated submit label)
  const productOrderLoadingHtml = renderToStaticMarkup(
    React.createElement(ProductOrderView, {
      product: {
        id: 'ff-diamond-bd',
        slug: 'ff-diamond-bd',
        title: 'Free Fire Diamond (BD)',
        subtitle: 'Instant UID Delivery',
        category: 'games',
        categoryLabel: 'Shooter Games',
        deliverySpeed: '~10 Sec',
        inputKind: 'uid',
        inputLabel: 'Player UID',
        inputPlaceholder: 'Enter UID',
        accentFrom: '#4f46e5',
        accentTo: '#7c3aed',
        iconKey: 'diamond',
        instructions: ['Enter Player ID'],
        packages: [
          { id: 'ff-115', label: '115 Diamond', priceBdt: 85, isActive: true },
        ],
      },
      user: mockUser,
      walletBalance: 0,
      onBack: () => {},
      onOrderCreated: () => {},
      onGoToOrders: () => {},
      onGoToWallet: () => {},
    })
  );
  assert.match(productOrderLoadingHtml, /Loading packages/);
  assert.match(productOrderLoadingHtml, /theme-skeleton/);
  assert.match(productOrderLoadingHtml, /Loading Packages\.\.\./);
});

import { WhatsAppFloatingButton } from '../components/WhatsAppFloatingButton.tsx';
import { UserDashboard } from '../components/UserDashboard.tsx';
import { MyProfileView } from '../components/MyProfileView.tsx';
import { WalletView } from '../components/WalletView.tsx';
import { SupportView } from '../components/SupportView.tsx';
import { buildWhatsAppUrl, normalizeWhatsAppDigits } from './adminLogic.ts';

test('WhatsAppFloatingButton formats wa.me URL, syncs settings/support/whatsapp, and renders green circle with pulse + tooltip', () => {
  assert.equal(normalizeWhatsAppDigits('+880 1711-223344'), '8801711223344');
  assert.equal(normalizeWhatsAppDigits('01711223344'), '8801711223344');
  assert.equal(normalizeWhatsAppDigits('   '), '');
  assert.equal(buildWhatsAppUrl('01711223344'), 'https://wa.me/8801711223344');
  assert.equal(buildWhatsAppUrl(''), null);

  // Reading settings/support/whatsapp from RTDB payload
  const parsedFromWhatsappKey = normalizeSiteSettings(
    {
      support: {
        whatsapp: '+8801812345678',
      },
    },
    {
      siteTitle: 'Default',
      logoUrl: '',
      faviconUrl: '',
      banners: [],
    }
  );
  assert.equal(parsedFromWhatsappKey.support?.whatsappNumber, '+8801812345678');

  // Empty string hides floating button cleanly
  const emptyWaHtml = renderToStaticMarkup(
    React.createElement(WhatsAppFloatingButton, { whatsappNumber: '' })
  );
  assert.equal(emptyWaHtml, '');

  // Valid number renders green circular button with pulse, tooltip, and new-tab wa.me link
  const waHtml = renderToStaticMarkup(
    React.createElement(WhatsAppFloatingButton, { whatsappNumber: '01799887766' })
  );
  assert.match(waHtml, /href="https:\/\/wa\.me\/8801799887766"/);
  assert.match(waHtml, /target="_blank"/);
  assert.match(waHtml, /rel="noopener noreferrer"/);
  assert.match(waHtml, /rounded-full/);
  assert.match(waHtml, /bg-\[#25D366\]/);
  assert.match(waHtml, /animate-ping/);
  assert.match(waHtml, /Need help\? Chat with us/);
  assert.match(waHtml, /<svg\b/);
});

test('Strict authentication: unauthenticated dashboard views and ProductOrderView hide wallet/guest profile and require sign-in', () => {
  const emptyProfile = {
    uid: '',
    displayName: '',
    email: '',
    phone: '',
    defaultFreeFireUid: '',
    defaultPubgUid: '',
    role: 'user' as const,
    isBanned: false,
    walletBalance: 0,
  };

  for (const tab of ['profile', 'orders', 'wallet', 'support'] as const) {
    const dashHtml = renderToStaticMarkup(
      React.createElement(UserDashboard, {
        activeTab: tab,
        onSelectTab: () => {},
        onBackToStore: () => {},
        user: null,
        profile: emptyProfile,
        orders: [],
        ordersLoading: false,
        deposits: [],
        refundRequests: [],
        tickets: [],
        ticketsLoading: false,
        onProfileUpdated: () => {},
        onDepositCompleted: () => {},
        onTicketSubmitted: () => {},
        onRefundRequested: () => {},
        onRequestSignIn: () => {},
      })
    );
    assert.match(dashHtml, /Please sign in to access your dashboard\./);
    assert.doesNotMatch(dashHtml, /Guest Gamer/);
    assert.doesNotMatch(dashHtml, /1,250/);
  }

  const profileHtml = renderToStaticMarkup(
    React.createElement(MyProfileView, {
      user: null,
      profile: emptyProfile,
      ordersCount: 0,
      openTicketsCount: 0,
      onProfileUpdated: () => {},
      onRequestSignIn: () => {},
      onSwitchTab: () => {},
    })
  );
  assert.match(profileHtml, /Please sign in to access your dashboard\./);
  assert.doesNotMatch(profileHtml, /Personal Info &amp; Saved Player IDs/);

  const ordersHtml = renderToStaticMarkup(
    React.createElement(MyOrdersView, {
      user: null,
      orders: [],
      refundRequests: [],
      loading: false,
      onBrowseStore: () => {},
      onRefundRequested: () => {},
    })
  );
  assert.match(ordersHtml, /Please sign in to access your dashboard\./);
  assert.doesNotMatch(ordersHtml, /this browser/);

  const walletHtml = renderToStaticMarkup(
    React.createElement(WalletView, {
      user: null,
      walletBalance: 999,
      orders: [],
      deposits: [],
      onDepositCompleted: () => {},
    })
  );
  assert.match(walletHtml, /Please sign in to access your dashboard\./);
  assert.doesNotMatch(walletHtml, /999/);
  assert.doesNotMatch(walletHtml, /Browser wallet/);

  const supportHtml = renderToStaticMarkup(
    React.createElement(SupportView, {
      user: null,
      profile: emptyProfile,
      orders: [],
      tickets: [],
      ticketsLoading: false,
      onTicketSubmitted: () => {},
    })
  );
  assert.match(supportHtml, /Please sign in to access your dashboard\./);
  assert.doesNotMatch(supportHtml, /Create Support Ticket/);

  const guestOrderHtml = renderToStaticMarkup(
    React.createElement(ProductOrderView, {
      product: {
        id: 'ff-diamond-bd',
        slug: 'ff-diamond-bd',
        title: 'Free Fire Diamond (BD)',
        subtitle: 'Instant UID Delivery',
        category: 'games',
        categoryLabel: 'Free Fire',
        deliverySpeed: '~10 Sec',
        inputKind: 'uid',
        inputLabel: 'Player UID',
        inputPlaceholder: 'Enter UID',
        accentFrom: '#4f46e5',
        accentTo: '#7c3aed',
        iconKey: 'diamond',
        instructions: ['Enter Player ID'],
        packages: [
          { id: 'ff-115', label: '115 Diamond', priceBdt: 85, isActive: true },
        ],
      },
      user: null,
      walletBalance: 1250,
      onBack: () => {},
      onOrderCreated: () => {},
      onGoToOrders: () => {},
      onGoToWallet: () => {},
      onRequestSignIn: () => {},
    })
  );
  assert.match(guestOrderHtml, /product-place-order-btn/);
  assert.doesNotMatch(guestOrderHtml, /Add to Cart/);
  assert.doesNotMatch(guestOrderHtml, /Buy Now/);
  assert.doesNotMatch(guestOrderHtml, /1,250/);
  assert.doesNotMatch(guestOrderHtml, /Need Wallet Balance/);
});

test('dynamic category normalization, validation, visibility, and game preservation', async () => {
  const { DEFAULT_CATEGORIES } = await import('../data/catalog.ts');
  const { AdminCategoriesSection } = await import(
    '../components/admin/AdminCategoriesSection.tsx'
  );
  const { SkeletonCategoryBar } = await import('../components/Skeletons.tsx');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const React = await import('react');

  assert.equal(slugifyCategoryName('Steam Gift Cards!'), 'steam-gift-cards');
  assert.equal(slugifyCategoryName('All'), 'category-all');

  const fallbackResult = normalizeCategoriesRtdb(null, false, DEFAULT_CATEGORIES);
  assert.equal(fallbackResult.length, DEFAULT_CATEGORIES.length);
  assert.equal(fallbackResult[0].slug, 'special');

  const rtdbNormalized = normalizeCategoriesRtdb(
    {
      a: { name: 'All Services', slug: 'all', order: 0, isActive: true },
      b: { name: 'Steam Cards', slug: 'steam-cards', order: 2, isActive: true, icon: '🎮' },
      c: { name: 'Hidden Gems', slug: 'hidden-gems', order: 1, isActive: false },
      d: { name: 'Free Fire', slug: 'freefire', order: 0, isActive: true },
    },
    true,
    DEFAULT_CATEGORIES
  );
  assert.equal(rtdbNormalized.length, 3);
  assert.deepEqual(
    rtdbNormalized.map((c) => c.slug),
    ['freefire', 'hidden-gems', 'steam-cards']
  );

  const visible = getVisibleCategoriesForStorefront(rtdbNormalized);
  assert.deepEqual(
    visible.map((c) => c.slug),
    ['freefire', 'steam-cards']
  );

  assert.equal(
    validateCategoryInput(
      { name: 'All Services', slug: 'all', order: 0 },
      rtdbNormalized
    ).valid,
    false
  );
  assert.equal(
    validateCategoryInput(
      { name: 'Steam Cards', slug: 'steam-cards-2', order: 4 },
      rtdbNormalized
    ).valid,
    false
  );
  assert.equal(
    validateCategoryInput(
      { name: 'Steam Cards', slug: 'steam-cards', order: 4 },
      rtdbNormalized,
      'b'
    ).valid,
    true
  );
  assert.equal(
    validateCategoryInput(
      { name: 'Valorant VP', slug: 'valorant-vp', order: 5, icon: '⚡' },
      rtdbNormalized
    ).valid,
    true
  );

  const serializedCats = serializeCategoriesForRtdb([
    { id: 'all', name: 'All Services', slug: 'all', order: -1, isActive: true },
    ...rtdbNormalized,
  ]);
  assert.equal(serializedCats.length, 3);
  assert.equal(serializedCats.some((c) => c.slug === 'all'), false);

  const customProduct: TopupProduct = {
    id: 'steam-us-10',
    slug: 'steam-us-10',
    title: 'Steam Wallet $10',
    subtitle: 'Instant Steam code',
    category: 'steam-cards',
    categoryLabel: 'Steam Cards',
    deliverySpeed: 'Instant',
    inputKind: 'email',
    inputLabel: 'Delivery Email',
    inputPlaceholder: 'you@gmail.com',
    accentFrom: '#1e293b',
    accentTo: '#334155',
    iconKey: 'voucher',
    isActive: true,
    sortOrder: 0,
    instructions: ['Delivered instantly'],
    packages: [{ id: 'steam-10', label: '$10 USD Code', priceBdt: 1220 }],
  };
  const rtdbGamePayload = serializeGameForRtdb(customProduct, 0);
  assert.equal(rtdbGamePayload.category, 'steam-cards');
  const hydratedGames = normalizeRealtimeGames({ 'steam-us-10': rtdbGamePayload });
  assert.equal(hydratedGames[0].category, 'steam-cards');
  assert.equal(hydratedGames[0].categoryLabel, 'Steam Cards');

  const skeletonHtml = renderToStaticMarkup(
    React.createElement(SkeletonCategoryBar, { count: 5 })
  );
  assert.match(skeletonHtml, /animate-pulse/);
  assert.match(skeletonHtml, /theme-skeleton/);

  const adminCatHtml = renderToStaticMarkup(
    React.createElement(AdminCategoriesSection, {
      categories: rtdbNormalized as StoreCategory[],
      products: [customProduct],
      isCategoriesDbBacked: true,
      onSaveCategories: async () => {},
    })
  );
  assert.match(adminCatHtml, /All Services/);
  assert.match(adminCatHtml, /Steam Cards/);
  assert.match(adminCatHtml, /Hidden Gems/);
  assert.match(adminCatHtml, /1 game assigned/);
});

test('Danger Zone: isDeleteConfirmationValid and formatClearDataSummary', async () => {
  const { isDeleteConfirmationValid, formatClearDataSummary } = await import('./adminLogic.ts');
  const { AdminDangerZoneSection } = await import(
    '../components/admin/AdminDangerZoneSection.tsx'
  );
  const { renderToStaticMarkup } = await import('react-dom/server');
  const React = await import('react');

  // Confirmation validation
  assert.equal(isDeleteConfirmationValid('DELETE'), true);
  assert.equal(isDeleteConfirmationValid('  DELETE  '), true);
  assert.equal(isDeleteConfirmationValid('delete'), false);
  assert.equal(isDeleteConfirmationValid('Delete'), false);
  assert.equal(isDeleteConfirmationValid(''), false);
  assert.equal(isDeleteConfirmationValid('NO'), false);

  // Summary formatting
  const summary1 = {
    orders: 45,
    deposits: 12,
    recentFeed: 20,
    tickets: 5,
    refundRequests: 2,
    couponUsages: 8,
    totalDeleted: 92,
  };
  const text1 = formatClearDataSummary(summary1);
  assert.match(text1, /Deleted 45 orders, 12 deposits/);
  assert.match(text1, /20 feed items/);
  assert.match(text1, /5 tickets/);
  assert.match(text1, /2 refund requests/);
  assert.match(text1, /8 coupon usages/);
  assert.match(text1, /92 total documents/);

  const summaryEmpty = {
    orders: 0,
    deposits: 0,
    recentFeed: 0,
    tickets: 0,
    refundRequests: 0,
    couponUsages: 0,
    totalDeleted: 0,
  };
  assert.match(formatClearDataSummary(summaryEmpty), /already empty/);

  // Render AdminDangerZoneSection
  const html = renderToStaticMarkup(
    React.createElement(AdminDangerZoneSection, {
      currentAdminUid: 'test_admin_uid_123',
      ordersCount: 45,
      depositsCount: 12,
      ticketsCount: 5,
      refundRequestsCount: 2,
      onDataCleared: () => {},
      onFullResetCompleted: () => {},
      onNotifyToast: () => {},
    })
  );

  assert.match(html, /test_admin_uid_123/);
  assert.match(html, /Clear Transactional Data/);
  assert.match(html, /Collections Permanently Deleted/);
  assert.match(html, /Preserved Data \(NOT Deleted\)/);
  assert.match(html, /45/);
  assert.match(html, /12/);
  assert.match(html, /orders/);
  assert.match(html, /deposits/);
  assert.match(html, /recentFeed/);
  assert.match(html, /tickets/);
  assert.match(html, /refundRequests/);
  assert.match(html, /couponUsages/);
  assert.match(html, /catalogProducts/);
  assert.match(html, /siteSettings/);
  assert.match(html, /coupons/);
});

test('Danger Zone: Full Website Reset validation and summary formatting', async () => {
  const { isResetWebsiteConfirmationValid, formatResetSummary } = await import('./adminLogic.ts');

  assert.equal(isResetWebsiteConfirmationValid('RESET WEBSITE'), true);
  assert.equal(isResetWebsiteConfirmationValid('  reset website  '), true);
  assert.equal(isResetWebsiteConfirmationValid('reset website'), true);
  assert.equal(isResetWebsiteConfirmationValid('RESET'), false);
  assert.equal(isResetWebsiteConfirmationValid(''), false);

  const mockResetSummary = {
    ordersDeleted: 10,
    depositsDeleted: 3,
    recentFeedDeleted: 5,
    ticketsDeleted: 2,
    refundRequestsDeleted: 1,
    couponUsagesDeleted: 4,
    couponsDeleted: 2,
    usersDeleted: 15,
    catalogProductsDeleted: 8,
    rtdbNodesCleared: 5,
    totalFirestoreDeleted: 50,
    reseeded: true,
  };

  const text = formatResetSummary(mockResetSummary);
  assert.match(text, /Full website reset complete/);
  assert.match(text, /10 orders/);
  assert.match(text, /15 users/);
  assert.match(text, /50 Firestore docs/);
  assert.match(text, /Reseeded: Yes/);
});

test('Footer Useful Links, policy routes (/terms, /refund, /privacy, /about), dark PolicyPageView, and AdminPoliciesSection', async () => {
  const {
    DEFAULT_POLICY_PAGES,
    isPolicyRouteView,
    normalizePoliciesSettings,
    resolveRouteViewFromUrl,
    validatePoliciesInput,
  } = await import('./adminLogic.ts');
  const { Footer } = await import('../components/Footer.tsx');
  const { PolicyPageView } = await import('../components/PolicyPageView.tsx');
  const { AdminPoliciesSection } = await import(
    '../components/admin/AdminPoliciesSection.tsx'
  );
  const { renderToStaticMarkup } = await import('react-dom/server');
  const React = await import('react');

  // 1. Route resolution for pathname, hash, and query param
  assert.equal(resolveRouteViewFromUrl('/terms', '', ''), 'terms');
  assert.equal(resolveRouteViewFromUrl('/refund/', '', ''), 'refund');
  assert.equal(resolveRouteViewFromUrl('/privacy', '', ''), 'privacy');
  assert.equal(resolveRouteViewFromUrl('/about', '', ''), 'about');
  assert.equal(resolveRouteViewFromUrl('/', '#terms', ''), 'terms');
  assert.equal(resolveRouteViewFromUrl('/', '', '?view=refund'), 'refund');
  assert.equal(isPolicyRouteView('terms'), true);
  assert.equal(isPolicyRouteView('refund'), true);
  assert.equal(isPolicyRouteView('privacy'), true);
  assert.equal(isPolicyRouteView('about'), true);
  assert.equal(isPolicyRouteView('home'), false);

  // 2. Policy normalization & validation (settings/policies)
  const normalizedFallback = normalizePoliciesSettings(null, DEFAULT_POLICY_PAGES);
  assert.match(normalizedFallback.terms, /শর্তাবলী গ্রহণ/);
  assert.match(normalizedFallback.refund, /রিফান্ড/);
  assert.match(normalizedFallback.privacy, /তথ্য সংগ্রহ/);
  assert.match(normalizedFallback.about, /আমরা কারা/);

  const customPolicies = normalizeSiteSettings(
    {
      siteTitle: 'JoldiTopUp',
      policies: {
        terms: 'Custom Terms EN & বাংলা',
        refund: 'Custom Refund EN & বাংলা',
        privacy: 'Custom Privacy EN & বাংলা',
        about: 'Custom About EN & বাংলা',
      },
    },
    {
      siteTitle: 'JoldiTopUp',
      logoUrl: '',
      faviconUrl: '',
      banners: [],
      policies: DEFAULT_POLICY_PAGES,
    }
  );
  assert.equal(customPolicies.policies?.terms, 'Custom Terms EN & বাংলা');
  assert.equal(customPolicies.policies?.refund, 'Custom Refund EN & বাংলা');
  assert.equal(customPolicies.policies?.privacy, 'Custom Privacy EN & বাংলা');
  assert.equal(customPolicies.policies?.about, 'Custom About EN & বাংলা');

  assert.equal(validatePoliciesInput(DEFAULT_POLICY_PAGES).valid, true);
  assert.equal(
    validatePoliciesInput({ ...DEFAULT_POLICY_PAGES, refund: '   ' }).valid,
    false
  );

  // 3. Footer Useful Links SSR check (visible on desktop & mobile, same tab)
  const footerHtml = renderToStaticMarkup(
    React.createElement(Footer, {
      onNavigate: () => {},
      onSelectProduct: () => {},
    })
  );
  assert.match(footerHtml, />Useful Links</);
  assert.match(footerHtml, /href="\/terms"[^>]*>Terms &amp; Conditions<\/a>/);
  assert.match(footerHtml, /href="\/refund"[^>]*>Returns &amp; Refund<\/a>/);
  assert.match(footerHtml, /href="\/privacy"[^>]*>Privacy Policy<\/a>/);
  assert.match(footerHtml, /href="\/about"[^>]*>About<\/a>/);
  assert.doesNotMatch(footerHtml, /href="\/terms"[^>]*target="_blank"/);
  assert.doesNotMatch(footerHtml, /href="\/refund"[^>]*target="_blank"/);
  assert.doesNotMatch(footerHtml, /href="\/privacy"[^>]*target="_blank"/);
  assert.doesNotMatch(footerHtml, /href="\/about"[^>]*target="_blank"/);
  assert.doesNotMatch(footerHtml, /hidden[^>]*Useful Links/);

  // 4. PolicyPageView dark-theme SSR check
  const termsHtml = renderToStaticMarkup(
    React.createElement(PolicyPageView, {
      policyKey: 'terms',
      policies: DEFAULT_POLICY_PAGES,
      siteTitle: 'JoldiTopUp — Instant Store',
      onBackToHome: () => {},
      onNavigatePolicy: () => {},
    })
  );
  assert.match(termsHtml, /bg-\[var\(--card-bg-dark\)\]/);
  assert.match(termsHtml, /border-slate-800/);
  assert.match(termsHtml, /Terms &amp; Conditions/);
  assert.match(termsHtml, /Back to Home/);
  assert.match(termsHtml, /শর্তাবলী গ্রহণ/);

  // 5. AdminPoliciesSection & AdminGeneralSettingsSection (Site Settings) SSR check
  const adminPoliciesHtml = renderToStaticMarkup(
    React.createElement(AdminPoliciesSection, {
      policies: DEFAULT_POLICY_PAGES,
      onSavePolicies: async () => {},
    })
  );
  assert.match(adminPoliciesHtml, /Useful Links &amp; Policy Pages/);
  assert.doesNotMatch(adminPoliciesHtml, /settings\/policies|RTDB/);
  assert.match(adminPoliciesHtml, /name="terms"/);
  assert.match(adminPoliciesHtml, /name="refund"/);
  assert.match(adminPoliciesHtml, /name="privacy"/);
  assert.match(adminPoliciesHtml, /name="about"/);
  assert.match(adminPoliciesHtml, /Save All Policies/);

  const { AdminGeneralSettingsSection } = await import(
    '../components/admin/AdminGeneralSettingsSection.tsx'
  );
  const siteSettingsHtml = renderToStaticMarkup(
    React.createElement(AdminGeneralSettingsSection, {
      policies: DEFAULT_POLICY_PAGES,
      products: [],
      onSaveGeneral: async () => {},
      onSavePolicies: async () => {},
    })
  );
  assert.match(siteSettingsHtml, /Policies &amp; About Content/);
  assert.doesNotMatch(siteSettingsHtml, /settings\/policies|RTDB/);
  assert.match(siteSettingsHtml, /name="policy-terms"/);
  assert.match(siteSettingsHtml, /name="policy-refund"/);
  assert.match(siteSettingsHtml, /name="policy-privacy"/);
  assert.match(siteSettingsHtml, /name="policy-about"/);
  assert.match(siteSettingsHtml, /Save Policies &amp; About/);
});

test('Dedicated Package Management section, RTDB serialization, and separated Games table render properly', async () => {
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { AdminPackagesSection } = await import(
    '../components/admin/AdminPackagesSection.tsx'
  );
  const { AdminCatalogSection } = await import(
    '../components/admin/AdminCatalogSection.tsx'
  );
  const { AdminPanel } = await import('../components/admin/AdminPanel.tsx');

  const sampleProducts: TopupProduct[] = [
    {
      id: 'ff-diamond-bd',
      slug: 'ff-diamond-bd',
      title: 'Free Fire Diamonds BD',
      subtitle: 'Instant UID Topup',
      category: 'games',
      categoryLabel: 'Popular Games',
      deliverySpeed: '~15 Sec',
      inputKind: 'uid',
      inputLabel: 'Player UID',
      inputPlaceholder: 'Enter UID',
      accentFrom: '#4f46e5',
      accentTo: '#7c3aed',
      iconKey: 'gamepad',
      isActive: true,
      instructions: [],
      packages: [
        {
          id: 'ff-100',
          label: '100 Diamonds',
          priceBdt: 85,
          unitAmount: '100 + 10 Bonus',
          popular: true,
          isActive: true,
          inStock: true,
          imageUrl: 'https://res.cloudinary.com/demo/image/upload/diamond.png',
        },
        {
          id: 'ff-weekly',
          label: 'Weekly Membership',
          priceBdt: 165,
          isActive: false,
          inStock: true,
        },
      ],
    },
    {
      id: 'pubg-uc',
      slug: 'pubg-uc',
      title: 'PUBG Mobile UC',
      subtitle: 'Global UC',
      category: 'games',
      categoryLabel: 'Popular Games',
      deliverySpeed: '~20 Sec',
      inputKind: 'uid',
      inputLabel: 'Character ID',
      inputPlaceholder: 'Enter ID',
      accentFrom: '#1e293b',
      accentTo: '#0f172a',
      iconKey: 'gamepad',
      isActive: true,
      instructions: [],
      packages: [
        {
          id: 'pubg-60',
          label: '60 UC',
          priceBdt: 115,
          isActive: true,
          inStock: true,
        },
      ],
    },
  ];

  // 1. serializePackagesForRtdb output check
  const serializedPkgs = serializePackagesForRtdb(sampleProducts[0].packages);
  assert.equal(serializedPkgs.length, 2);
  assert.equal(serializedPkgs[0].id, 'ff-100');
  assert.equal(serializedPkgs[0].label, '100 Diamonds');
  assert.equal(serializedPkgs[0].priceBdt, 85);
  assert.equal(serializedPkgs[0].isActive, true);
  assert.equal(
    serializedPkgs[0].imageUrl,
    'https://res.cloudinary.com/demo/image/upload/diamond.png'
  );
  assert.equal(serializedPkgs[1].isActive, false);

  // 2. AdminPackagesSection SSR check (filtered to ff-diamond-bd)
  const packagesHtml = renderToStaticMarkup(
    React.createElement(AdminPackagesSection, {
      products: sampleProducts,
      selectedGameId: 'ff-diamond-bd',
      onSelectGameId: () => {},
      isCloudBacked: true,
      onSaveGamePackages: async () => {},
    })
  );
  assert.match(packagesHtml, /Package Management/);
  assert.match(packagesHtml, /synced live to the storefront/);
  assert.doesNotMatch(packagesHtml, /games\/ff-diamond-bd\/packages|RTDB/);
  assert.match(packagesHtml, /\+ Add Package/);
  assert.match(packagesHtml, /id="package-game-filter"/);
  assert.match(packagesHtml, /Free Fire Diamonds BD \(2 packs\)/);
  assert.match(packagesHtml, /PUBG Mobile UC \(1 packs\)/);
  assert.match(packagesHtml, /100 Diamonds/);
  assert.match(packagesHtml, /Weekly Membership/);
  assert.match(packagesHtml, /৳85/);
  assert.match(packagesHtml, /Toggle active status for 100 Diamonds/);
  assert.match(packagesHtml, /Edit 100 Diamonds/);
  assert.match(packagesHtml, /Delete 100 Diamonds/);

  // 3. AdminCatalogSection SSR check: inline Package Manager drawer removed, Packs badge kept
  const catalogHtml = renderToStaticMarkup(
    React.createElement(AdminCatalogSection, {
      products: sampleProducts,
      isCloudBacked: true,
      onSaveProduct: async () => {},
      onDeleteProduct: async () => {},
      onManagePackages: () => {},
    })
  );
  assert.match(catalogHtml, /1\/2 Packs/);
  assert.match(catalogHtml, /1\/1 Packs/);
  assert.match(catalogHtml, /Manage packages for Free Fire Diamonds BD/);
  assert.doesNotMatch(catalogHtml, /Close Packages/);

  // 4. AdminPanel sidebar has both 'Games & Packs' and 'Package Management'
  const panelHtml = renderToStaticMarkup(
    React.createElement(AdminPanel, {
      currentAdminUid: 'admin-1',
      currentAdminEmail: 'admin@jolditopup.com',
      siteSettings: {
        siteTitle: 'JoldiTopUp',
        logoUrl: '',
        faviconUrl: '',
        banners: [],
      },
      categories: [],
      isCategoriesDbBacked: true,
      catalogProducts: sampleProducts,
      isCatalogCloudBacked: true,
      paymentMethods: [],
      onSiteSettingsUpdated: () => {},
      onCategoriesUpdated: () => {},
      onCatalogUpdated: () => {},
      onPaymentMethodsUpdated: () => {},
      onBackToStore: () => {},
    })
  );
  assert.match(panelHtml, /Games &amp; Packs/);
  assert.match(panelHtml, /Package Management/);
});

test('COD Seller Bangladesh ProductOrderView, sorted active packages, price range, HTML sanitizer, and Game Description CMS', async () => {
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { sanitizeRichHtml } = await import('./htmlSanitizer.ts');
  const {
    DEFAULT_GAME_DESCRIPTION,
    formatPackagePriceRange,
    getActiveSortedPackages,
    normalizeGameDescriptionSettings,
    validateGameDescriptionInput,
  } = await import('./adminLogic.ts');
  const { AdminGeneralSettingsSection } = await import(
    '../components/admin/AdminGeneralSettingsSection.tsx'
  );

  // 1. HTML Sanitizer blocks XSS and keeps safe formatting
  const dirtyHtml = `<p>Hello <b>Gamers</b></p><script>alert(1)</script><a href="javascript:alert(2)" onclick="hack()">Bad</a><a href="https://jolditopup.com">Support</a><ul><li onmouseover="x()">Item 1</li></ul>`;
  const cleanHtml = sanitizeRichHtml(dirtyHtml);
  assert.doesNotMatch(cleanHtml, /<script/i);
  assert.doesNotMatch(cleanHtml, /javascript:/i);
  assert.doesNotMatch(cleanHtml, /onclick/i);
  assert.doesNotMatch(cleanHtml, /onmouseover/i);
  assert.match(cleanHtml, /<b>Gamers<\/b>/);
  assert.match(cleanHtml, /href="https:\/\/jolditopup\.com"/);
  assert.match(cleanHtml, /rel="noopener noreferrer"/);
  assert.match(cleanHtml, /<li>Item 1<\/li>/);

  // Plain text preserves line breaks and escapes entities safely
  const plainTextHtml = sanitizeRichHtml('Line one & two <customtag>\nLine two');
  assert.match(plainTextHtml, /Line one &amp; two/);
  assert.doesNotMatch(plainTextHtml, /<customtag>/);
  assert.match(plainTextHtml, /<br \/>/);

  // 2. Active + sorted package filtering and price range formatting
  const packages = [
    { id: 'p3', label: 'Weekly Pass', priceBdt: 115, order: 2, isActive: true },
    { id: 'p-hidden', label: 'Hidden VIP', priceBdt: 50, order: 0, isActive: false },
    { id: 'p1', label: '80Cp', priceBdt: 115, order: 0, isActive: true },
    { id: 'p2', label: '10800Cp', priceBdt: 22200, order: 1, isActive: true },
  ];
  const sortedActive = getActiveSortedPackages(packages);
  assert.deepEqual(
    sortedActive.map((p) => p.label),
    ['80Cp', '10800Cp', 'Weekly Pass']
  );
  assert.equal(formatPackagePriceRange(packages), '৳115.00 – ৳22,200.00');
  assert.equal(
    formatPackagePriceRange([{ id: 'only', label: '80Cp', priceBdt: 115, isActive: true }]),
    '৳115.00'
  );

  // 3. Global & Per-Game description normalization and serialization
  const normalizedDesc = normalizeGameDescriptionSettings(
    {
      warningNote: 'অর্ডার করার আগে অবশ্যই Description ভালোভাবে পড়ুন!',
      content: '<b>Global Rules</b><ul><li>Check UID</li></ul>',
    },
    DEFAULT_GAME_DESCRIPTION
  );
  assert.equal(
    normalizedDesc.warningNote,
    'অর্ডার করার আগে অবশ্যই Description ভালোভাবে পড়ুন!'
  );
  assert.equal(validateGameDescriptionInput(normalizedDesc).valid, true);
  assert.equal(validateGameDescriptionInput({ content: '   ' }).valid, false);

  const codProduct: TopupProduct = {
    id: '',
    slug: 'cod-mobile-cp',
    title: 'Call of Duty Mobile CP (BD)',
    subtitle: 'Automated Top-Up',
    category: 'games',
    categoryLabel: 'Shooter Games',
    deliverySpeed: '~15 Sec',
    inputKind: 'uid',
    inputLabel: 'Player UID',
    inputPlaceholder: 'Enter UID',
    accentFrom: '#4f46e5',
    accentTo: '#7c3aed',
    iconKey: 'gamepad',
    instructions: ['Keep game logged out for login topup'],
    packages,
  };

  const rtdbSerializedGame = serializeGameForRtdb(
    { ...codProduct, id: 'cod-mobile-cp', description: '<b>CODM Override Note</b>' },
    0
  );
  assert.equal(rtdbSerializedGame.description, '<b>CODM Override Note</b>');
  const hydratedGame = normalizeRealtimeGames({
    'cod-mobile-cp': rtdbSerializedGame,
  })[0];
  assert.equal(hydratedGame.description, '<b>CODM Override Note</b>');
  assert.deepEqual(
    hydratedGame.packages.filter((p) => p.isActive !== false).map((p) => p.label),
    ['80Cp', '10800Cp', 'Weekly Pass']
  );

  // 4. ProductOrderView SSR: dropdown, price range, warning banner, Description & Additional info tabs
  const orderHtml = renderToStaticMarkup(
    React.createElement(ProductOrderView, {
      product: codProduct,
      user: null,
      walletBalance: 0,
      gameDescriptionSettings: normalizedDesc,
      onBack: () => {},
      onOrderCreated: () => {},
      onGoToOrders: () => {},
      onGoToWallet: () => {},
    })
  );
  assert.match(orderHtml, /bg-\[var\(--card-bg-dark\)\]/);
  assert.match(orderHtml, /৳115\.00 – ৳22,200\.00/);
  assert.match(orderHtml, /অর্ডার করার আগে অবশ্যই Description ভালোভাবে পড়ুন!/);
  assert.match(orderHtml, /<select[^>]*id="package-option-select"/);
  assert.match(orderHtml, /<option value=""[^>]*>Choose an option<\/option>/);
  assert.match(orderHtml, /80Cp - ৳115/);
  assert.match(orderHtml, /10800Cp - ৳22,200/);
  assert.match(orderHtml, /Weekly Pass - ৳115/);
  assert.doesNotMatch(orderHtml, /Hidden VIP/);
  assert.match(orderHtml, />Description<\/span>/);
  assert.match(orderHtml, />Additional information<\/span>/);
  assert.match(orderHtml, /<b>Global Rules<\/b>/);

  // 5. Per-game description overrides global description + Additional info tab works
  const overrideHtml = renderToStaticMarkup(
    React.createElement(ProductOrderView, {
      product: { ...codProduct, description: '<b>Custom Per-Game Rules</b><script>bad()</script>' },
      user: null,
      walletBalance: 0,
      gameDescriptionSettings: normalizedDesc,
      initialTab: 'additional',
      onBack: () => {},
      onOrderCreated: () => {},
      onGoToOrders: () => {},
      onGoToWallet: () => {},
    })
  );
  assert.match(overrideHtml, /Call of Duty Mobile CP \(BD\)/);
  assert.match(overrideHtml, /3 active packages/);
  assert.doesNotMatch(overrideHtml, /<script/);

  // 6. AdminGeneralSettingsSection renders Game Description editor
  const adminHtml = renderToStaticMarkup(
    React.createElement(AdminGeneralSettingsSection, {
      gameDescription: normalizedDesc,
      products: [codProduct],
      onSaveGeneral: async () => {},
      onSaveGameDescription: async () => {},
    })
  );
  assert.match(adminHtml, /Game Description \(Global Product Instructions\)/);
  assert.doesNotMatch(adminHtml, /settings\/gameDescription|RTDB/);
  assert.match(adminHtml, /name="game-description-warning"/);
  assert.match(adminHtml, /name="game-description-content"/);
  assert.match(adminHtml, /Save Game Description/);
});

test('Default copy hygiene, required policy pages, zero AI placeholder images, and zero fake seed orders', async () => {
  const { CATALOG_PRODUCTS, HERO_SLIDES, INITIAL_FEED_ITEMS } = await import(
    '../data/catalog.ts'
  );
  const {
    DEFAULT_FOOTER_SETTINGS,
    DEFAULT_GAME_DESCRIPTION,
    DEFAULT_NOTICE_TEXT,
    DEFAULT_POLICY_PAGES,
  } = await import('./adminLogic.ts');

  assert.equal(INITIAL_FEED_ITEMS.length, 0);

  for (const slide of HERO_SLIDES) {
    assert.equal((slide.imageUrl || '').includes('/src/assets/images/'), false);
    assert.doesNotMatch(slide.subtitle ?? '', /10 seconds|zero hidden fees/i);
  }

  for (const prod of CATALOG_PRODUCTS) {
    assert.equal((prod.imageUrl || '').includes('/src/assets/images/'), false);
    assert.doesNotMatch(prod.deliverySpeed, /10 Sec Auto|Instant Bot/i);
  }

  assert.doesNotMatch(DEFAULT_NOTICE_TEXT, /১০ সেকেন্ডে/);
  assert.doesNotMatch(DEFAULT_FOOTER_SETTINGS.siteDescription, /Bangladesh's fast 24\/7 automated platform/i);
  assert.match(DEFAULT_GAME_DESCRIPTION.content, /১–১০ মিনিট/);
  assert.match(DEFAULT_GAME_DESCRIPTION.content, /bKash, Nagad, Rocket, Upay/);

  assert.ok(DEFAULT_POLICY_PAGES.terms.trim().length > 50);
  assert.ok(DEFAULT_POLICY_PAGES.refund.trim().length > 50);
  assert.ok(DEFAULT_POLICY_PAGES.privacy.trim().length > 50);
  assert.ok(DEFAULT_POLICY_PAGES.about.trim().length > 50);
  assert.doesNotMatch(DEFAULT_POLICY_PAGES.about, /Why Gamers Trust|কেন আমরাই সেরা/i);
});

test('Site Settings Theme Colour presets, hex normalization/validation, RTDB rules, and Admin UI live preview', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const {
    applyThemeColorToDocument,
    computeThemeColorScale,
    DEFAULT_THEME_COLOR,
    normalizeHexColor,
    normalizeSiteSettings,
    THEME_COLOR_PRESETS,
    validateThemeColorInput,
  } = await import('./adminLogic.ts');
  const { AdminGeneralSettingsSection } = await import(
    '../components/admin/AdminGeneralSettingsSection.tsx'
  );

  // 1. 7 preset swatches: purple, blue, green, red, orange, teal, pink
  assert.equal(THEME_COLOR_PRESETS.length, 7);
  assert.deepEqual(
    THEME_COLOR_PRESETS.map((p) => p.id),
    ['purple', 'blue', 'green', 'red', 'orange', 'teal', 'pink']
  );

  // 2. Hex normalization & validation
  assert.equal(normalizeHexColor('#2563EB'), '#2563eb');
  assert.equal(normalizeHexColor('059669'), '#059669');
  assert.equal(normalizeHexColor('#F0A'), '#ff00aa');
  assert.equal(normalizeHexColor('not-a-color'), DEFAULT_THEME_COLOR);
  assert.equal(validateThemeColorInput('#dc2626').valid, true);
  assert.equal(validateThemeColorInput('#xyz').valid, false);
  assert.equal(validateThemeColorInput('').valid, false);

  // 3. Contrast & scale calculation
  const tealPalette = computeThemeColorScale('#0d9488');
  assert.equal(tealPalette.hex, '#0d9488');
  assert.equal(tealPalette.onPrimary, '#ffffff');
  assert.match(tealPalette.scale[700], /^#[0-9a-f]{6}$/);

  const brightYellowPalette = computeThemeColorScale('#fde047');
  assert.equal(brightYellowPalette.onPrimary, '#0f172a');

  // 3b. applyThemeColorToDocument sets --primary-color, --primary-hover, and smooth transition state
  const cssVars: Record<string, string> = {};
  const mockRoot = {
    dataset: {} as Record<string, string>,
    style: {
      setProperty(k: string, v: string) {
        cssVars[k] = v;
      },
    },
  };
  const prevDoc = (globalThis as { document?: unknown }).document;
  const prevWin = (globalThis as { window?: unknown }).window;
  (globalThis as { document: unknown }).document = {
    documentElement: mockRoot,
    querySelector: () => null,
  };
  (globalThis as { window: unknown }).window = {
    setTimeout: () => 1,
    clearTimeout: () => {},
  };
  try {
    applyThemeColorToDocument(undefined);
    assert.equal(cssVars['--primary-color'], DEFAULT_THEME_COLOR);
    assert.equal(cssVars['--color-violet-600'], DEFAULT_THEME_COLOR);
    assert.equal(cssVars['--text-primary'], '#0f172a');
    assert.equal(cssVars['--text-secondary'], '#475569');
    assert.match(cssVars['--primary-light'], /^#[0-9a-f]{6}$/);
    assert.match(cssVars['--page-bg'], /^#[0-9a-f]{6}$/);
    assert.match(cssVars['--card-bg'], /^#[0-9a-f]{6}$/);
    assert.match(cssVars['--page-bg-dark'], /^#[0-9a-f]{6}$/);
    assert.match(cssVars['--card-bg-dark'], /^#[0-9a-f]{6}$/);
    const defaultPageBg = cssVars['--page-bg'];
    const defaultNavbarBg = cssVars['--navbar-bg'];
    const defaultFooterBg = cssVars['--footer-bg'];
    assert.notEqual(defaultPageBg, '#ffffff');
    assert.equal(mockRoot.dataset.themeTransitioning, undefined);

    applyThemeColorToDocument('#2563eb');
    assert.equal(cssVars['--primary-color'], '#2563eb');
    assert.match(cssVars['--primary-hover'], /^#[0-9a-f]{6}$/);
    assert.equal(cssVars['--color-violet-600'], '#2563eb');
    assert.equal(cssVars['--skeleton-bg'], 'rgba(37, 99, 235, 0.18)');
    assert.equal(cssVars['--skeleton-highlight'], 'rgba(37, 99, 235, 0.3)');
    assert.equal(cssVars['--skeleton-border'], 'rgba(37, 99, 235, 0.35)');
    assert.equal(cssVars['--skeleton-bg-light'], 'rgba(37, 99, 235, 0.1)');
    assert.match(cssVars['--page-bg'], /^#[0-9a-f]{6}$/);
    assert.notEqual(cssVars['--page-bg'], defaultPageBg);
    assert.notEqual(cssVars['--navbar-bg'], defaultNavbarBg);
    assert.notEqual(cssVars['--footer-bg'], defaultFooterBg);
    assert.notEqual(cssVars['--page-bg'], '#ffffff');
    assert.equal(mockRoot.dataset.themeColor, '#2563eb');
    assert.equal(mockRoot.dataset.themeTransitioning, 'true');

    const {
      SkeletonBanner,
      SkeletonCard,
      SkeletonRow,
      SkeletonCategoryBar,
      StorefrontLoadingSkeleton,
      AdminSectionLoadingSkeleton,
    } = await import('../components/Skeletons.tsx');
    const skeletonHtml = renderToStaticMarkup(
      React.createElement(
        'div',
        null,
        React.createElement(SkeletonBanner),
        React.createElement(SkeletonCard, { variant: 'game' }),
        React.createElement(SkeletonCard, { variant: 'package' }),
        React.createElement(SkeletonRow, { variant: 'feed' }),
        React.createElement(SkeletonRow, { variant: 'order-card' }),
        React.createElement(SkeletonRow, { variant: 'table' }),
        React.createElement(SkeletonCategoryBar),
        React.createElement(StorefrontLoadingSkeleton),
        React.createElement(AdminSectionLoadingSkeleton)
      )
    );
    assert.ok(skeletonHtml.includes('theme-skeleton'));
    assert.ok(skeletonHtml.includes('theme-skeleton-border'));
    assert.equal(/bg-(purple|violet|gray|slate-800|slate-900|slate-950)/.test(skeletonHtml), false);
  } finally {
    if (prevDoc === undefined) delete (globalThis as { document?: unknown }).document;
    else (globalThis as { document?: unknown }).document = prevDoc;
    if (prevWin === undefined) delete (globalThis as { window?: unknown }).window;
    else (globalThis as { window?: unknown }).window = prevWin;
  }

  // 4. normalizeSiteSettings hydrates settings/themeColor cleanly
  const hydrated = normalizeSiteSettings(
    {
      siteTitle: 'JoldiTopUp',
      themeColor: '#2563EB',
    },
    {
      siteTitle: 'Default',
      logoUrl: '',
      faviconUrl: '',
      banners: [],
      themeColor: DEFAULT_THEME_COLOR,
    }
  );
  assert.equal(hydrated.themeColor, '#2563eb');

  // 5. RTDB rules enforce public read and admin-only write on settings/themeColor
  const rulesRaw = fs.readFileSync(
    path.resolve(process.cwd(), 'database.rules.json'),
    'utf8'
  );
  const rulesJson = JSON.parse(rulesRaw);
  const themeRule = rulesJson.rules?.settings?.themeColor;
  assert.ok(themeRule);
  assert.equal(themeRule['.read'], true);
  assert.match(themeRule['.write'], /admins/);
  assert.match(themeRule['.validate'], /\^#\[0-9a-fA-F\]\{6\}\$/);

  // 6. AdminGeneralSettingsSection SSR markup includes picker, hex input, 7 swatches & live preview
  const html = renderToStaticMarkup(
    React.createElement(AdminGeneralSettingsSection, {
      themeColor: '#059669',
      products: [],
      onSaveGeneral: async () => {},
      onSaveThemeColor: async () => {},
    })
  );
  assert.match(html, /Theme Colour/);
  assert.doesNotMatch(html, /settings\/themeColor|RTDB/);
  assert.match(html, /type="color"/);
  assert.match(html, /name="theme-color-hex"/);
  assert.match(html, /value="#059669"/);
  for (const preset of THEME_COLOR_PRESETS) {
    assert.match(html, new RegExp(`Select ${preset.label}`));
  }
  assert.match(html, /data-testid="theme-color-live-preview"/);
  assert.match(html, /Save Theme Colour/);
});

test('Site Settings SEO Settings normalizer, validation, fallback resolution, document meta updater, RTDB rules, and Admin UI', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const {
    applySeoMetadataToDocument,
    DEFAULT_SEO_META_DESCRIPTION,
    DEFAULT_SEO_META_TITLE,
    normalizeSeoSettings,
    normalizeSiteSettings,
    resolveEffectiveSeoMetadata,
    validateSeoSettingsInput,
  } = await import('./adminLogic.ts');
  const { AdminGeneralSettingsSection } = await import(
    '../components/admin/AdminGeneralSettingsSection.tsx'
  );

  // 1. Normalization & length validation
  assert.deepEqual(normalizeSeoSettings(null), {
    metaTitle: '',
    metaDescription: '',
  });
  assert.deepEqual(
    normalizeSeoSettings({
      metaTitle: '  JoldiTopUp — Fast BD Top-Up  ',
      metaDescription: '  Order Free Fire Diamonds & PUBG UC with bKash.  ',
    }),
    {
      metaTitle: 'JoldiTopUp — Fast BD Top-Up',
      metaDescription: 'Order Free Fire Diamonds & PUBG UC with bKash.',
    }
  );
  assert.equal(
    validateSeoSettingsInput({ metaTitle: '', metaDescription: '' }).valid,
    true
  );
  assert.equal(
    validateSeoSettingsInput({
      metaTitle: 'a'.repeat(161),
      metaDescription: '',
    }).valid,
    false
  );
  assert.equal(
    validateSeoSettingsInput({
      metaTitle: 'Valid',
      metaDescription: 'b'.repeat(501),
    }).valid,
    false
  );

  // 2. Empty DB values preserve fallback defaults from index.html
  const fromEmpty = resolveEffectiveSeoMetadata(
    { metaTitle: '', metaDescription: '' },
    {
      title: DEFAULT_SEO_META_TITLE,
      description: DEFAULT_SEO_META_DESCRIPTION,
    }
  );
  assert.equal(fromEmpty.title, DEFAULT_SEO_META_TITLE);
  assert.equal(fromEmpty.description, DEFAULT_SEO_META_DESCRIPTION);

  // Non-empty DB values override title & description cleanly
  const fromCustom = resolveEffectiveSeoMetadata(
    {
      metaTitle: 'Custom Meta Title BD',
      metaDescription: 'Custom Meta Description for gamers in Bangladesh.',
    },
    {
      title: DEFAULT_SEO_META_TITLE,
      description: DEFAULT_SEO_META_DESCRIPTION,
    }
  );
  assert.equal(fromCustom.title, 'Custom Meta Title BD');
  assert.equal(
    fromCustom.description,
    'Custom Meta Description for gamers in Bangladesh.'
  );

  // 3. applySeoMetadataToDocument updates/creates description, og:title, og:description, twitter:title, twitter:description
  type MockMetaEl = {
    content: string;
    attrs: Record<string, string>;
    getAttribute: (name: string) => string | null;
    setAttribute: (name: string, val: string) => void;
  };
  const makeMetaEl = (initialContent = ''): MockMetaEl => ({
    content: initialContent,
    attrs: initialContent ? { content: initialContent } : {},
    getAttribute(name: string) {
      return this.attrs[name] ?? null;
    },
    setAttribute(name: string, val: string) {
      this.attrs[name] = val;
      if (name === 'content') this.content = val;
    },
  });
  const headNodes: MockMetaEl[] = [];
  const ogTitleEl = makeMetaEl(DEFAULT_SEO_META_TITLE);
  ogTitleEl.setAttribute('property', 'og:title');
  const ogDescEl = makeMetaEl(DEFAULT_SEO_META_DESCRIPTION);
  ogDescEl.setAttribute('property', 'og:description');
  headNodes.push(ogTitleEl, ogDescEl);

  // Notice description, twitter:title, twitter:description start absent to test create-if-not-exists!
  const mockDoc: {
    title: string;
    head: { appendChild: (el: MockMetaEl) => void };
    createElement: (tag: string) => MockMetaEl;
    querySelector: (selector: string) => MockMetaEl | null;
  } = {
    title: DEFAULT_SEO_META_TITLE,
    head: {
      appendChild(el: MockMetaEl) {
        headNodes.push(el);
      },
    },
    createElement() {
      return makeMetaEl('');
    },
    querySelector(selector: string) {
      const m = /^meta\[(name|property)="([^"]+)"\]$/.exec(selector);
      if (!m) return null;
      return headNodes.find((n) => n.getAttribute(m[1]) === m[2]) ?? null;
    },
  };
  const prevDoc = (globalThis as { document?: unknown }).document;
  (globalThis as { document: unknown }).document = mockDoc;
  try {
    applySeoMetadataToDocument({
      title: 'Live Updated SEO Title',
      description: 'Live Updated SEO Description.',
    });
    assert.equal(mockDoc.title, 'Live Updated SEO Title');
    assert.equal(
      mockDoc.querySelector('meta[name="description"]')?.content,
      'Live Updated SEO Description.'
    );
    assert.equal(
      mockDoc.querySelector('meta[property="og:title"]')?.content,
      'Live Updated SEO Title'
    );
    assert.equal(
      mockDoc.querySelector('meta[property="og:description"]')?.content,
      'Live Updated SEO Description.'
    );
    assert.equal(
      mockDoc.querySelector('meta[name="twitter:title"]')?.content,
      'Live Updated SEO Title'
    );
    assert.equal(
      mockDoc.querySelector('meta[name="twitter:description"]')?.content,
      'Live Updated SEO Description.'
    );
  } finally {
    if (prevDoc === undefined) delete (globalThis as { document?: unknown }).document;
    else (globalThis as { document?: unknown }).document = prevDoc;
  }

  // 4. normalizeSiteSettings hydrates settings.seo cleanly
  const hydrated = normalizeSiteSettings(
    {
      siteTitle: 'JoldiTopUp',
      seo: {
        metaTitle: 'Best Game Store BD',
        metaDescription: 'Fast Free Fire and PUBG top-up store.',
      },
    },
    {
      siteTitle: 'Default',
      logoUrl: '',
      faviconUrl: '',
      banners: [],
    }
  );
  assert.deepEqual(hydrated.seo, {
    metaTitle: 'Best Game Store BD',
    metaDescription: 'Fast Free Fire and PUBG top-up store.',
  });

  // 5. RTDB rules enforce public read & admin-only write on settings/seo
  const rulesRaw = fs.readFileSync(
    path.resolve(process.cwd(), 'database.rules.json'),
    'utf8'
  );
  const rulesJson = JSON.parse(rulesRaw);
  const seoRule = rulesJson.rules?.settings?.seo;
  assert.ok(seoRule);
  assert.equal(seoRule['.read'], true);
  assert.match(seoRule['.write'], /admins/);
  assert.match(seoRule['.validate'], /metaTitle/);
  assert.match(seoRule['.validate'], /metaDescription/);

  // 6. index.html retains non-empty fallback defaults including og:* and twitter:* tags
  const indexHtml = fs.readFileSync(
    path.resolve(process.cwd(), 'index.html'),
    'utf8'
  );
  assert.match(indexHtml, /<title>JoldiTopUp — গেম টপ-আপ ও ডিজিটাল স্টোর বাংলাদেশ<\/title>/);
  assert.match(indexHtml, /<meta name="description" content="বাংলাদেশে গেম টপ-আপ ও ডিজিটাল ভাউচার কিনুন সহজে/);
  assert.match(indexHtml, /<meta name="twitter:title" content="JoldiTopUp — গেম টপ-আপ ও ডিজিটাল স্টোর বাংলাদেশ"/);
  assert.match(indexHtml, /<meta name="twitter:description" content="বাংলাদেশে গেম টপ-আপ ও ডিজিটাল ভাউচার কিনুন সহজে/);

  const adminHtml = renderToStaticMarkup(
    React.createElement(AdminGeneralSettingsSection, {
      seoSettings: {
        metaTitle: 'Custom Admin Meta Title',
        metaDescription: 'Custom Admin Meta Description',
      },
      products: [],
      onSaveGeneral: async () => {},
      onSaveSeoSettings: async () => {},
    })
  );
  assert.match(adminHtml, /SEO Settings/);
  assert.doesNotMatch(adminHtml, /settings\/seo|RTDB/);
  assert.match(adminHtml, /name="seo-meta-title"/);
  assert.match(adminHtml, /value="Custom Admin Meta Title"/);
  assert.match(adminHtml, /name="seo-meta-description"/);
  assert.match(adminHtml, /Custom Admin Meta Description/);
  assert.match(adminHtml, /data-testid="seo-snippet-preview"/);
  assert.match(adminHtml, /Save SEO Settings/);
});

test('Glass Effect theme system: normalization, CSS variables, RTDB rules, stylesheet utilities, and Admin UI', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const {
    DEFAULT_GLASS_EFFECT,
    GLASS_INTENSITY_OPTIONS,
    normalizeGlassEffect,
    getGlassIntensitySpec,
    applyGlassEffectToDocument,
  } = await import('./adminLogic.ts');
  const { AdminGeneralSettingsSection } = await import(
    '../components/admin/AdminGeneralSettingsSection.tsx'
  );

  // 1. Normalization & defaults
  assert.deepEqual(normalizeGlassEffect(null), DEFAULT_GLASS_EFFECT);
  assert.deepEqual(normalizeGlassEffect({ enabled: true, intensity: 'strong' }), {
    enabled: true,
    intensity: 'strong',
  });
  assert.deepEqual(normalizeGlassEffect({ enabled: 'yes', intensity: 'ultra' }), {
    enabled: false,
    intensity: 'medium',
  });
  assert.equal(getGlassIntensitySpec('light').blurPx, 10);
  assert.equal(getGlassIntensitySpec('medium').blurPx, 16);
  assert.equal(getGlassIntensitySpec('medium').saturatePct, 160);
  assert.equal(getGlassIntensitySpec('strong').blurPx, 24);
  assert.equal(GLASS_INTENSITY_OPTIONS.length, 3);

  // 2. applyGlassEffectToDocument updates dataset and CSS variables
  const cssVars: Record<string, string> = {};
  const dataset: Record<string, string> = {};
  const mockRoot = {
    dataset,
    style: {
      setProperty(k: string, v: string) {
        cssVars[k] = v;
      },
    },
  };
  const prevDoc = (globalThis as { document?: unknown }).document;
  (globalThis as { document: unknown }).document = { documentElement: mockRoot };
  try {
    applyGlassEffectToDocument({ enabled: true, intensity: 'medium' });
    assert.equal(dataset.glass, 'on');
    assert.equal(dataset.glassIntensity, 'medium');
    assert.equal(cssVars['--glass-blur'], '16px');
    assert.equal(cssVars['--glass-saturate'], '160%');
    assert.equal(cssVars['--glass-bg-light'], 'rgba(255, 255, 255, 0.6)');
    assert.equal(cssVars['--glass-bg-dark'], 'rgba(255, 255, 255, 0.08)');
    assert.equal(cssVars['--glass-border-dark'], 'rgba(255, 255, 255, 0.18)');

    applyGlassEffectToDocument({ enabled: false, intensity: 'strong' });
    assert.equal(dataset.glass, 'off');
    assert.equal(dataset.glassIntensity, 'strong');
    assert.equal(cssVars['--glass-blur'], '24px');
  } finally {
    if (prevDoc === undefined) delete (globalThis as { document?: unknown }).document;
    else (globalThis as { document?: unknown }).document = prevDoc;
  }

  // 3. RTDB rules enforce public read & admin-only write on settings/glassEffect
  const rulesRaw = fs.readFileSync(
    path.resolve(process.cwd(), 'database.rules.json'),
    'utf8'
  );
  const rulesJson = JSON.parse(rulesRaw);
  const glassRule = rulesJson.rules?.settings?.glassEffect;
  assert.ok(glassRule);
  assert.equal(glassRule['.read'], true);
  assert.match(glassRule['.write'], /admins/);
  assert.match(glassRule['.validate'], /enabled/);
  assert.match(glassRule['.validate'], /intensity/);

  // 4. index.css defines scoped glass utility classes with -webkit-backdrop-filter and mesh backdrop
  const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
  assert.match(css, /html\[data-glass="on"\] \.theme-page/);
  assert.match(css, /html\[data-glass="on"\] \.theme-page-dark/);
  assert.match(css, /html\[data-glass="on"\] \.glass-card/);
  assert.match(css, /html\[data-glass="on"\] \.glass-card-dark/);
  assert.match(css, /html\[data-glass="on"\] \.glass-navbar/);
  assert.match(css, /html\[data-glass="on"\] \.glass-modal/);
  assert.match(css, /html\[data-glass="on"\] \.glass-modal-dark/);
  assert.match(css, /html\[data-glass="on"\] \.glass-footer/);
  assert.match(css, /html\[data-glass="on"\] \.glass-section/);
  assert.match(css, /-webkit-backdrop-filter:\s*blur\(var\(--glass-blur\)\)/);

  // 5. AdminGeneralSettingsSection renders Glass Effect toggle, slider, and live preview
  const html = renderToStaticMarkup(
    React.createElement(AdminGeneralSettingsSection, {
      glassEffect: { enabled: true, intensity: 'strong' },
      products: [],
      onSaveGeneral: async () => {},
      onSaveGlassEffect: async () => {},
    })
  );
  assert.match(html, /Glass Effect/);
  assert.doesNotMatch(html, /settings\/glassEffect|RTDB/);
  assert.match(html, /Glass Intensity/);
  assert.match(html, /type="range"/);
  assert.match(html, /Light/);
  assert.match(html, /Medium/);
  assert.match(html, /Strong/);
  assert.match(html, /data-testid="glass-effect-live-preview"/);
  assert.match(html, /Save Glass Effect/);
});

test('EmonPay route resolution (/payment/success), Paid/Failed counts, and revenue exclusion', () => {
  assert.equal(
    resolveRouteViewFromUrl('/payment/success', '', '?orderId=ord_1&transactionId=tx_1'),
    'payment-success'
  );
  assert.equal(
    resolveRouteViewFromUrl('/payment/success/', '', '?orderId=ord_1?transaction_id=tx_2'),
    'payment-success'
  );
  assert.equal(resolveRouteViewFromUrl('/payment', '', ''), 'payment');

  const now = Date.now();
  const sample: OrderRecord[] = [
    {
      id: 'mp_paid',
      orderNumber: 'JT-201',
      userId: 'u1',
      customerName: 'A',
      productId: 'ff-diamond-bd',
      productTitle: 'Free Fire',
      packageId: 'ff-115',
      packageLabel: '115 DM',
      amountBdt: 78,
      playerUid: '111111',
      zoneId: '',
      paymentMethod: 'emonpay',
      senderNumber: '',
      trxId: '',
      paymentTxnId: 'MP-TXN-201',
      status: 'Paid',
      createdAtMs: now,
    },
    {
      id: 'mp_failed',
      orderNumber: 'JT-202',
      userId: 'u1',
      customerName: 'A',
      productId: 'ff-diamond-bd',
      productTitle: 'Free Fire',
      packageId: 'ff-115',
      packageLabel: '115 DM',
      amountBdt: 500,
      playerUid: '111111',
      zoneId: '',
      paymentMethod: 'emonpay',
      senderNumber: '',
      trxId: '',
      status: 'Failed',
      createdAtMs: now,
    },
  ];

  const counts = computeOrderStatusCounts(sample, new Set());
  assert.equal(counts.Paid, 1);
  assert.equal(counts.Failed, 1);

  const stats = computeAdminOverviewStats(sample, [], [], [], now);
  assert.equal(stats.todaySalesBdt, 78);
  assert.equal(stats.processingOrdersCount, 1);
});

test('getMinProductPrice guards empty, inactive, and invalid package arrays without returning Infinity', async () => {
  const { getMinProductPrice } = await import('./adminLogic.ts');

  assert.equal(getMinProductPrice([]), null);
  assert.equal(
    getMinProductPrice([
      { id: 'bad1', label: 'Broken', priceBdt: Number.NaN, isActive: true },
      { id: 'bad2', label: 'Negative', priceBdt: -10, isActive: true },
    ]),
    null
  );
  assert.equal(
    getMinProductPrice([
      { id: 'inactive', label: 'Old', priceBdt: 25, isActive: false },
      { id: 'active1', label: 'Weekly', priceBdt: 165, isActive: true },
      { id: 'active2', label: 'Diamond', priceBdt: 95, isActive: true },
    ]),
    95
  );
  assert.equal(
    getMinProductPrice([{ id: 'only-inactive', label: 'Old', priceBdt: 50, isActive: false }]),
    50
  );
});

test('resolveRouteStateFromUrl, resolveRouteViewFromUrl, and buildRouteUrlForView cover all SPA views', async () => {
  const {
    buildRouteUrlForView,
    resolveRouteStateFromUrl,
    resolveRouteViewFromUrl,
  } = await import('./adminLogic.ts');

  assert.equal(resolveRouteViewFromUrl('/', '#orders', ''), 'orders');
  assert.equal(resolveRouteViewFromUrl('/orders', '', ''), 'orders');
  assert.equal(resolveRouteViewFromUrl('/', '', '?view=orders'), 'orders');

  assert.equal(resolveRouteViewFromUrl('/', '#profile', ''), 'profile');
  assert.equal(resolveRouteViewFromUrl('/profile', '', ''), 'profile');

  assert.equal(resolveRouteViewFromUrl('/', '#support', ''), 'support');
  assert.equal(resolveRouteViewFromUrl('/support', '', ''), 'support');

  assert.equal(resolveRouteViewFromUrl('/', '#wallet', ''), 'wallet');
  assert.equal(resolveRouteViewFromUrl('/', '#cart', ''), 'cart');

  assert.deepEqual(
    resolveRouteStateFromUrl('/', '#product/FreeFire-BD', ''),
    { view: 'product', productId: 'FreeFire-BD' }
  );
  assert.deepEqual(
    resolveRouteStateFromUrl('/product/pubg-uc-bd', '', ''),
    { view: 'product', productId: 'pubg-uc-bd' }
  );
  assert.deepEqual(
    resolveRouteStateFromUrl('/', '', '?view=product&id=codm-cp'),
    { view: 'product', productId: 'codm-cp' }
  );

  assert.deepEqual(
    resolveRouteStateFromUrl('/', '#order-success/ORD_991A', ''),
    { view: 'order-success', orderId: 'ORD_991A' }
  );
  assert.deepEqual(
    resolveRouteStateFromUrl('/', '#order-success', ''),
    { view: 'order-success', orderId: undefined }
  );
  assert.deepEqual(
    resolveRouteStateFromUrl('/order-success/ORD_77', '', ''),
    { view: 'order-success', orderId: 'ORD_77' }
  );

  assert.equal(buildRouteUrlForView('home'), '/');
  assert.equal(buildRouteUrlForView('cart'), '/#cart');
  assert.equal(buildRouteUrlForView('orders'), '/#orders');
  assert.equal(buildRouteUrlForView('profile'), '/#profile');
  assert.equal(buildRouteUrlForView('wallet'), '/#wallet');
  assert.equal(buildRouteUrlForView('support'), '/#support');
  assert.equal(
    buildRouteUrlForView('product', { productId: 'ff-diamond-bd' }),
    '/#product/ff-diamond-bd'
  );
  assert.equal(
    buildRouteUrlForView('order-success', { orderId: 'ord_123' }),
    '/#order-success/ord_123'
  );
  assert.equal(buildRouteUrlForView('terms'), '/terms');
  assert.equal(buildRouteUrlForView('admin-login'), '/#admin-login');
});

test('HeroCarousel omits hardcoded ff-diamond-bd fallback and LatestOrdersFeed / WalletView / CheckoutView render DB error retry banners without fake MFS defaults', async () => {
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { HeroCarousel } = await import('../components/HeroCarousel.tsx');
  const { LatestOrdersFeed } = await import('../components/LatestOrdersFeed.tsx');
  const { WalletView } = await import('../components/WalletView.tsx');
  const { CheckoutView } = await import('../components/CheckoutView.tsx');
  const { MFS_CHANNELS, INITIAL_FEED_ITEMS } = await import('../data/catalog.ts');
  const { DEFAULT_PAYMENT_METHODS, DEFAULT_DEPOSIT_METHODS } = await import(
    './paymentGatewayUtils.ts'
  );
  const { buildDynamicPaymentOptions } = await import('./checkoutLogic.ts');
  const { createEmptyCartState, addItemToCartState, createCartItemFromSelection } =
    await import('./cartLogic.ts');

  assert.equal(MFS_CHANNELS.length, 0);
  assert.equal(INITIAL_FEED_ITEMS.length, 0);
  assert.equal(DEFAULT_PAYMENT_METHODS.length, 0);
  assert.equal(DEFAULT_DEPOSIT_METHODS.length, 0);
  assert.equal(buildDynamicPaymentOptions([]).length, 0);

  const heroSlideNoLink = renderToStaticMarkup(
    React.createElement(HeroCarousel, {
      slides: [
        {
          id: 'slide-1',
          eyebrow: 'Promo',
          title: 'Mega Sale',
          subtitle: 'Top up fast',
          ctaLabel: 'Shop',
          targetProductId: '',
          redirectLink: '',
          imageUrl: '',
        },
      ],
      loading: false,
      onSelectProduct: () => {},
      onNavigate: () => {},
    })
  );
  assert.doesNotMatch(heroSlideNoLink, /ff-diamond-bd/);
  assert.doesNotMatch(heroSlideNoLink, />Shop</);

  const feedErrHtml = renderToStaticMarkup(
    React.createElement(LatestOrdersFeed, {
      items: [],
      loading: false,
      error: 'Unable to load recent orders from the server. Please retry.',
      onRetry: () => {},
    })
  );
  assert.match(feedErrHtml, /data-testid="feed-error-banner"/);
  assert.match(feedErrHtml, /Retry/);

  const sampleUser = {
    uid: 'user-err-1',
    email: 'player@example.com',
    emailVerified: true,
    displayName: 'Player One',
  } as unknown as import('firebase/auth').User;

  const walletErrHtml = renderToStaticMarkup(
    React.createElement(WalletView, {
      user: sampleUser,
      walletBalance: 0,
      depositMethods: [],
      depositMethodsLoading: false,
      depositMethodsError: 'Unable to load deposit methods right now.',
      onRetryDepositMethods: () => {},
      orders: [],
      deposits: [],
      onDepositCompleted: () => {},
    })
  );
  assert.match(walletErrHtml, /data-testid="wallet-deposit-error-banner"/);
  assert.match(walletErrHtml, /Retry/);
  assert.doesNotMatch(walletErrHtml, /01798440210|01845331902/);

  let cart = createEmptyCartState();
  cart = addItemToCartState(
    cart,
    createCartItemFromSelection({
      product: {
        id: 'ff-diamond-bd',
        slug: 'ff-diamond-bd',
        title: 'Free Fire Diamond (BD)',
        subtitle: 'Instant UID Delivery',
        category: 'games',
        categoryLabel: 'Shooter Games',
        deliverySpeed: '~10 Sec',
        inputKind: 'uid',
        inputLabel: 'Player UID',
        inputPlaceholder: 'Enter UID',
        accentFrom: '#4f46e5',
        accentTo: '#7c3aed',
        iconKey: 'diamond',
        instructions: ['Enter Player ID'],
        packages: [{ id: 'ff-115', label: '115 Diamond', priceBdt: 85, isActive: true }],
      },
      pkg: { id: 'ff-115', label: '115 Diamond', priceBdt: 85, isActive: true },
      quantity: 1,
      playerUid: '2448910532',
    })
  );

  const checkoutErrHtml = renderToStaticMarkup(
    React.createElement(CheckoutView, {
      cart,
      user: sampleUser,
      profile: {
        uid: 'user-err-1',
        email: 'player@example.com',
        displayName: 'Player One',
        phone: '01712345678',
        address: 'Dhaka',
        walletBalance: 0,
        role: 'user',
        isBanned: false,
      },
      walletBalance: 0,
      paymentMethods: [],
      paymentMethodsLoading: false,
      paymentMethodsError: 'Unable to load payment numbers from the server.',
      onRetryPaymentMethods: () => {},
      initialStep: 3,
      onBackToCart: () => {},
      onBackToStore: () => {},
      onGoToOrders: () => {},
      onGoToWallet: () => {},
      onRequestSignIn: () => {},
      onOrdersPlaced: () => {},
    })
  );
  assert.match(checkoutErrHtml, /data-testid="checkout-payment-error-banner"/);
  assert.match(checkoutErrHtml, /Retry/);
  assert.doesNotMatch(checkoutErrHtml, /01798440210|01845331902/);
});

test('HeroCarousel renders uncropped object-contain mobile banner fit and AdminDangerZoneSection covers all collections', async () => {
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { HeroCarousel } = await import('../components/HeroCarousel.tsx');
  const { AdminDangerZoneSection } = await import(
    '../components/admin/AdminDangerZoneSection.tsx'
  );
  const { formatClearDataSummary, formatResetSummary } = await import('./adminLogic.ts');
  const { CATALOG_PRODUCTS } = await import('../data/catalog.ts');
  const { DEFAULT_CATALOG_SEED } = await import('../../functions/api/_lib/resetDefaults.js');

  const bannerOnlyHtml = renderToStaticMarkup(
    React.createElement(HeroCarousel, {
      slides: [
        {
          id: 'banner-img-only',
          imageUrl: 'https://example.com/banner-4-3.jpg',
          redirectLink: 'ff-diamond-bd',
        },
      ],
      loading: false,
      onSelectProduct: () => {},
      onNavigate: () => {},
    })
  );

  assert.match(bannerOnlyHtml, /hero-banner-glow-frame overflow-hidden w-full max-w-full/);
  assert.match(bannerOnlyHtml, /min-h-\[190px\] sm:min-h-0 sm:h-\[310px\]/);
  assert.match(bannerOnlyHtml, /w-full h-auto max-h-none object-contain object-center/);
  assert.match(bannerOnlyHtml, /sm:h-full sm:max-h-none sm:object-cover/);
  assert.match(bannerOnlyHtml, /blur-2xl/);
  assert.doesNotMatch(bannerOnlyHtml, /max-h-\[340px\]/);
  assert.doesNotMatch(bannerOnlyHtml, /relative w-full aspect-\[16\/9\] sm:aspect-auto/);

  const overlayBannerHtml = renderToStaticMarkup(
    React.createElement(HeroCarousel, {
      slides: [
        {
          id: 'banner-overlay',
          imageUrl: 'https://example.com/banner-wide.jpg',
          eyebrow: 'Flash Sale',
          title: 'Mega Top-Up',
          subtitle: 'Instant BD delivery',
          ctaLabel: 'Order',
          redirectLink: 'pubg-mobile-uc',
        },
      ],
      loading: false,
      onSelectProduct: () => {},
      onNavigate: () => {},
    })
  );

  assert.doesNotMatch(overlayBannerHtml, /relative w-full aspect-\[16\/9\] min-h-\[190px\]/);
  assert.match(overlayBannerHtml, /min-h-\[190px\] sm:min-h-0 sm:h-\[310px\]/);
  assert.match(overlayBannerHtml, /w-full h-auto max-h-none object-contain object-center/);
  assert.match(overlayBannerHtml, /sm:h-full sm:max-h-none sm:object-cover/);

  const dangerHtml = renderToStaticMarkup(
    React.createElement(AdminDangerZoneSection, {
      currentAdminUid: 'admin_uid_xyz',
      ordersCount: 1,
      depositsCount: 2,
      ticketsCount: 3,
      refundRequestsCount: 4,
      onDataCleared: () => {},
      onFullResetCompleted: () => {},
      onNotifyToast: () => {},
    })
  );

  assert.match(dangerHtml, /paymentTransactions/);
  assert.match(dangerHtml, /paymentWebhooks/);
  assert.match(dangerHtml, /counters/);
  assert.match(dangerHtml, /carts/);
  assert.match(dangerHtml, /adminAuditLogs/);

  const purgeSummaryText = formatClearDataSummary({
    orders: 1,
    deposits: 0,
    recentFeed: 0,
    tickets: 0,
    refundRequests: 0,
    couponUsages: 0,
    paymentTransactions: 2,
    paymentWebhooks: 3,
    counters: 1,
    carts: 1,
    totalDeleted: 8,
  });
  assert.match(purgeSummaryText, /2 payment transactions/);
  assert.match(purgeSummaryText, /3 webhook logs/);

  const resetSummaryText = formatResetSummary({
    ordersDeleted: 1,
    depositsDeleted: 0,
    recentFeedDeleted: 0,
    ticketsDeleted: 0,
    refundRequestsDeleted: 0,
    couponUsagesDeleted: 0,
    paymentTransactionsDeleted: 4,
    paymentWebhooksDeleted: 5,
    couponsDeleted: 0,
    usersDeleted: 2,
    catalogProductsDeleted: 3,
    rtdbNodesCleared: 6,
    totalFirestoreDeleted: 15,
    reseeded: true,
  });
  assert.match(resetSummaryText, /4 payment txns/);
  assert.match(resetSummaryText, /5 webhooks/);

  assert.equal(DEFAULT_CATALOG_SEED.length, CATALOG_PRODUCTS.length);
  for (let i = 0; i < CATALOG_PRODUCTS.length; i += 1) {
    assert.equal(DEFAULT_CATALOG_SEED[i].id, CATALOG_PRODUCTS[i].id);
    assert.equal(DEFAULT_CATALOG_SEED[i].packages.length, CATALOG_PRODUCTS[i].packages.length);
  }
});

test('Low-priority polish fixes: Vite ESM dirname, cleanup, App Check env/DEV gate, HTML lang=bn, AuthModal reset, safe Footer links, and plain Admin copy', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { Footer } = await import('../components/Footer.tsx');
  const { AuthModal } = await import('../components/AuthModal.tsx');
  const { AdminDangerZoneSection } = await import(
    '../components/admin/AdminDangerZoneSection.tsx'
  );
  const { AdminOrdersSection } = await import(
    '../components/admin/AdminOrdersSection.tsx'
  );

  // 1. vite.config.ts uses import.meta.dirname and not __dirname
  const viteConfigSrc = fs.readFileSync(path.resolve(process.cwd(), 'vite.config.ts'), 'utf8');
  assert.match(viteConfigSrc, /import\.meta\.dirname/);
  assert.doesNotMatch(viteConfigSrc, /__dirname/);

  // 2. Leftover switch-to-emonpay.mjs removed
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'switch-to-emonpay.mjs')), false);

  // 3. Unused transformCloudinaryBannerUrl import removed from AdminBannerManager.tsx
  const bannerMgrSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/admin/AdminBannerManager.tsx'),
    'utf8'
  );
  assert.doesNotMatch(bannerMgrSrc, /transformCloudinaryBannerUrl/);

  // 5. firebase.ts reads VITE_RECAPTCHA_SITE_KEY with fallback and gates debug token behind DEV
  const firebaseSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/firebase.ts'), 'utf8');
  assert.match(firebaseSrc, /VITE_RECAPTCHA_SITE_KEY/);
  assert.match(firebaseSrc, /DEV === true/);
  assert.match(firebaseSrc, /FIREBASE_APPCHECK_DEBUG_TOKEN/);

  // 6. index.html uses lang="bn"
  const indexHtmlSrc = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  assert.match(indexHtmlSrc, /<html lang="bn">/);

  // 8. AuthModal resets all form fields on close & mode switch
  const authModalSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/AuthModal.tsx'),
    'utf8'
  );
  assert.match(authModalSrc, /clearAuthFields/);
  assert.match(authModalSrc, /setConfirmPassword\(''\)/);
  assert.match(authModalSrc, /setShowPassword\(false\)/);
  const authModalHtml = renderToStaticMarkup(
    React.createElement(AuthModal, {
      open: true,
      initialMode: 'login',
      onClose: () => {},
      onAuthenticated: () => {},
    })
  );
  assert.match(authModalHtml, /Sign In/);

  // 9. Footer filters unsafe link targets before rendering
  const footerHtml = renderToStaticMarkup(
    React.createElement(Footer, {
      footer: {
        siteDescription: 'Safe links test',
        banglaNote: '',
        helplineNumber: '',
        helplineTime: '',
        copyrightText: '© 2026 JoldiTopUp',
        popularLinks: [
          { id: 'bad_js', label: 'XSS Link', target: 'javascript:alert(1)' },
          { id: 'bad_data', label: 'Data Link', target: 'data:text/html,evil' },
          { id: 'good_slug', label: 'Free Fire', target: 'ff-diamond-bd' },
        ],
        supportLinks: [
          { id: 'good_https', label: 'Help Site', target: 'https://example.com/help' },
          { id: 'bad_vb', label: 'Bad Script', target: 'vbscript:msgbox(1)' },
        ],
      },
      onNavigate: () => {},
      onSelectProduct: () => {},
    })
  );
  assert.match(footerHtml, /Free Fire/);
  assert.match(footerHtml, /https:\/\/example\.com\/help/);
  assert.doesNotMatch(footerHtml, /XSS Link|Data Link|Bad Script|javascript:|data:text\/html|vbscript:/i);

  // 10. AdminOrdersSection uses "Copy Order Details" (no truncated "Copy Details")
  const ordersSectionSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/admin/AdminOrdersSection.tsx'),
    'utf8'
  );
  assert.match(ordersSectionSrc, /Copy Order Details/);
  assert.doesNotMatch(ordersSectionSrc, /['"]Copy Details['"]/);
  const ordersHtml = renderToStaticMarkup(
    React.createElement(AdminOrdersSection, {
      orders: [
        {
          id: 'ord_copy_1',
          orderNumber: 'JT-COPY-1',
          userId: 'u1',
          customerName: 'Test Buyer',
          productId: 'ff-diamond-bd',
          productTitle: 'Free Fire',
          packageId: 'ff-115',
          packageLabel: '115 DM',
          amountBdt: 85,
          playerUid: '123456',
          zoneId: '',
          paymentMethod: 'bkash',
          senderNumber: '01711111111',
          trxId: 'TRX1',
          status: 'Pending',
          createdAtMs: Date.now(),
        },
      ],
      onUpdateStatus: async () => {},
      onCopyOrderDetails: async () => {},
      onCopyCredentials: async () => {},
    })
  );
  assert.match(ordersHtml, /Copy Order Details/);

  // 11. Admin UI avoids RTDB / Realtime Database / Firestore wording
  const dangerHtml = renderToStaticMarkup(
    React.createElement(AdminDangerZoneSection, {
      currentAdminUid: 'admin_1',
      ordersCount: 0,
      depositsCount: 0,
      ticketsCount: 0,
      refundRequestsCount: 0,
      onDataCleared: () => {},
      onFullResetCompleted: () => {},
      onNotifyToast: () => {},
    })
  );
  assert.doesNotMatch(dangerHtml, /\b(RTDB|Firestore|Realtime Database)\b/i);
});


