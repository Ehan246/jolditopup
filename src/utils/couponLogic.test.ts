import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { User } from 'firebase/auth';
import { CartView } from '../components/CartView';
import { CheckoutView } from '../components/CheckoutView';
import { AdminCouponsSection } from '../components/admin/AdminCouponsSection';
import { AdminOrdersSection } from '../components/admin/AdminOrdersSection';
import type {
  CouponRecord,
  CouponUsageRecord,
  OrderRecord,
  TopupProduct,
  UserProfile,
} from '../types/store';
import {
  addItemToCartState,
  calculateCartTotals,
  createCartItemFromSelection,
  createEmptyCartState,
} from './cartLogic';
import {
  computeCouponDiscount,
  isCouponExpired,
  validateAdminCouponDraft,
  validateDynamicCoupon,
} from './couponLogic';

const SAMPLE_PRODUCT: TopupProduct = {
  id: 'ff-diamond-bd',
  slug: 'ff-diamond-bd',
  title: 'Free Fire Diamond (BD)',
  subtitle: 'Instant UID Top-Up',
  category: 'freefire',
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
    { id: 'ff-610', label: '610 Diamond', priceBdt: 410, isActive: true },
  ],
};

const SAMPLE_USER = {
  uid: 'user-123',
  displayName: 'Rehan Auth',
  email: 'rehan@example.com',
  phoneNumber: null,
} as unknown as User;

const SAMPLE_PROFILE: UserProfile = {
  uid: 'user-123',
  displayName: 'Rehan Ahmed',
  email: 'rehan@example.com',
  phone: '01712345678',
  address: 'House 12, Road 4, Mirpur 10, Dhaka',
  defaultFreeFireUid: '2448910532',
  role: 'user',
  isBanned: false,
  walletBalance: 1500,
};

function makeCoupon(overrides: Partial<CouponRecord> = {}): CouponRecord {
  return {
    id: 'WELCOME10',
    code: 'WELCOME10',
    type: 'percent',
    value: 10,
    minOrderAmount: 0,
    perUserLimit: 1,
    usedCount: 0,
    active: true,
    createdAtMs: 1000,
    updatedAtMs: 1000,
    ...overrides,
  };
}

test('computeCouponDiscount handles percent with cap, fixed BDT, and subtotal cap (never negative)', () => {
  assert.equal(
    computeCouponDiscount({ type: 'percent', value: 10 }, 820),
    82
  );
  assert.equal(
    computeCouponDiscount({ type: 'percent', value: 25, maxDiscount: 150 }, 1000),
    150
  );
  assert.equal(
    computeCouponDiscount({ type: 'fixed', value: 50 }, 410),
    50
  );
  // Fixed discount larger than subtotal caps to subtotal so payable never drops below 0
  assert.equal(
    computeCouponDiscount({ type: 'fixed', value: 500 }, 200),
    200
  );
  assert.equal(
    computeCouponDiscount({ type: 'fixed', value: 50 }, 0),
    0
  );
});

test('validateDynamicCoupon enforces active, expiry, usageLimit, minOrderAmount, perUserLimit, and normalization', () => {
  const nowMs = new Date(2026, 5, 15, 12, 0, 0).getTime(); // June 15, 2026 noon local
  const coupons: CouponRecord[] = [
    makeCoupon({
      id: 'WELCOME10',
      code: 'WELCOME10',
      type: 'percent',
      value: 10,
      minOrderAmount: 200,
      maxDiscount: 100,
      expiryDate: '2026-06-15',
      usageLimit: 5,
      perUserLimit: 2,
      usedCount: 2,
      active: true,
    }),
    makeCoupon({
      id: 'OFFCOUPON',
      code: 'OFFCOUPON',
      active: false,
    }),
    makeCoupon({
      id: 'OLDCOUPON',
      code: 'OLDCOUPON',
      expiryDate: '2026-06-14',
      active: true,
    }),
    makeCoupon({
      id: 'MAXEDOUT',
      code: 'MAXEDOUT',
      usageLimit: 3,
      usedCount: 3,
      active: true,
    }),
    makeCoupon({
      id: 'BIGSAVE',
      code: 'BIGSAVE',
      type: 'fixed',
      value: 900,
      minOrderAmount: 0,
      perUserLimit: 1,
      usedCount: 0,
      active: true,
    }),
  ];

  // Missing code
  const notFound = validateDynamicCoupon({
    code: 'INVALID99',
    coupons,
    subtotalBdt: 500,
    nowMs,
  });
  assert.equal(notFound.valid, false);
  assert.equal(notFound.error, 'Invalid coupon');

  // Inactive coupon
  const inactive = validateDynamicCoupon({
    code: 'OFFCOUPON',
    coupons,
    subtotalBdt: 500,
    nowMs,
  });
  assert.equal(inactive.valid, false);
  assert.match(inactive.error ?? '', /inactive/i);

  // Expired coupon vs same-day validity
  assert.equal(isCouponExpired('2026-06-14', nowMs), true);
  assert.equal(isCouponExpired('2026-06-15', nowMs), false);
  const expired = validateDynamicCoupon({
    code: 'OLDCOUPON',
    coupons,
    subtotalBdt: 500,
    nowMs,
  });
  assert.equal(expired.valid, false);
  assert.equal(expired.error, 'Coupon expired');

  // Usage limit reached
  const maxed = validateDynamicCoupon({
    code: 'MAXEDOUT',
    coupons,
    subtotalBdt: 500,
    nowMs,
  });
  assert.equal(maxed.valid, false);
  assert.match(maxed.error ?? '', /usage limit/i);

  // Minimum order not met
  const minCheck = validateDynamicCoupon({
    code: 'WELCOME10',
    coupons,
    subtotalBdt: 150,
    nowMs,
  });
  assert.equal(minCheck.valid, false);
  assert.equal(minCheck.error, 'Minimum order ৳200 required');

  // Per-user limit check (1/2 passes, 2/2 fails)
  const oneUse: CouponUsageRecord[] = [
    {
      id: 'u1',
      couponId: 'WELCOME10',
      couponCode: 'WELCOME10',
      userId: 'user-123',
      orderId: 'o1',
      orderNumber: 'JT-1',
      discountBdt: 50,
      createdAtMs: 100,
    },
  ];
  const validTrimmed = validateDynamicCoupon({
    code: '  welcome10 ',
    coupons,
    subtotalBdt: 1500,
    userUsages: oneUse,
    userId: 'user-123',
    nowMs,
  });
  assert.equal(validTrimmed.valid, true);
  assert.equal(validTrimmed.discountBdt, 100); // capped at maxDiscount: 100
  assert.equal(validTrimmed.finalTotalBdt, 1400);

  const twoUses: CouponUsageRecord[] = [
    ...oneUse,
    { ...oneUse[0], id: 'u2', orderId: 'o2', orderNumber: 'JT-2' },
  ];
  const perUserExceeded = validateDynamicCoupon({
    code: 'WELCOME10',
    coupons,
    subtotalBdt: 1500,
    userUsages: twoUses,
    userId: 'user-123',
    nowMs,
  });
  assert.equal(perUserExceeded.valid, false);
  assert.match(perUserExceeded.error ?? '', /2\/2/);

  // Fixed coupon exceeding subtotal caps cleanly
  const cappedToSubtotal = validateDynamicCoupon({
    code: 'BIGSAVE',
    coupons,
    subtotalBdt: 410,
    nowMs,
  });
  assert.equal(cappedToSubtotal.valid, true);
  assert.equal(cappedToSubtotal.discountBdt, 410);
  assert.equal(cappedToSubtotal.finalTotalBdt, 0);
});

test('calculateCartTotals supports live dynamic coupons with perUserLimit and expiry', () => {
  let cart = createEmptyCartState();
  cart = addItemToCartState(
    cart,
    createCartItemFromSelection({
      product: SAMPLE_PRODUCT,
      pkg: SAMPLE_PRODUCT.packages[1], // 410
      quantity: 2, // 820
      playerUid: '2448910532',
    })
  );

  const dynamicCoupons: CouponRecord[] = [
    makeCoupon({
      id: 'FLAT50',
      code: 'FLAT50',
      type: 'fixed',
      value: 50,
      minOrderAmount: 500,
      perUserLimit: 1,
    }),
  ];

  const validTotals = calculateCartTotals(cart.items, 'flat50', {
    dynamicCoupons,
    userUsages: [],
    userId: 'user-123',
  });
  assert.equal(validTotals.subtotalBdt, 820);
  assert.equal(validTotals.discountBdt, 50);
  assert.equal(validTotals.totalBdt, 770);
  assert.equal(validTotals.appliedCoupon?.code, 'FLAT50');

  const alreadyUsedTotals = calculateCartTotals(cart.items, 'flat50', {
    dynamicCoupons,
    userUsages: [
      {
        id: 'use-1',
        couponId: 'FLAT50',
        couponCode: 'FLAT50',
        userId: 'user-123',
        orderId: 'ord-1',
        orderNumber: 'JT-100',
        discountBdt: 50,
        createdAtMs: 500,
      },
    ],
    userId: 'user-123',
  });
  assert.equal(alreadyUsedTotals.appliedCoupon, null);
  assert.equal(alreadyUsedTotals.discountBdt, 0);
  assert.equal(alreadyUsedTotals.totalBdt, 820);
  assert.match(alreadyUsedTotals.couponError ?? '', /1\/1/);
});

test('validateAdminCouponDraft rejects duplicates and invalid values', () => {
  const existing = [makeCoupon({ id: 'WELCOME10', code: 'WELCOME10' })];

  const dup = validateAdminCouponDraft(
    {
      code: ' welcome10 ',
      type: 'percent',
      value: 15,
      minOrderAmount: 0,
      perUserLimit: 1,
      active: true,
    },
    existing
  );
  assert.equal(dup.valid, false);
  assert.match(dup.error ?? '', /already exists/);

  const overPercent = validateAdminCouponDraft(
    {
      code: 'MEGA120',
      type: 'percent',
      value: 120,
      minOrderAmount: 0,
      perUserLimit: 1,
      active: true,
    },
    existing
  );
  assert.equal(overPercent.valid, false);

  const editOk = validateAdminCouponDraft(
    {
      code: 'WELCOME10',
      type: 'percent',
      value: 20,
      minOrderAmount: 100,
      maxDiscount: 200,
      perUserLimit: 2,
      active: true,
    },
    existing,
    'WELCOME10'
  );
  assert.equal(editOk.valid, true);
  assert.equal(editOk.normalizedCode, 'WELCOME10');
});

test('CartView and CheckoutView render dynamic coupons, Step 2 toggle, AdminCouponsSection, and AdminOrdersSection badges', () => {
  const dynamicCoupons: CouponRecord[] = [
    makeCoupon({
      id: 'WELCOME10',
      code: 'WELCOME10',
      type: 'percent',
      value: 10,
      minOrderAmount: 200,
      maxDiscount: 150,
      usedCount: 4,
      usageLimit: 50,
      expiryDate: '2028-12-31',
    }),
  ];

  let cart = createEmptyCartState();
  cart = addItemToCartState(
    cart,
    createCartItemFromSelection({
      product: SAMPLE_PRODUCT,
      pkg: SAMPLE_PRODUCT.packages[1],
      quantity: 2,
      playerUid: '2448910532',
    })
  );

  // CartView with live dynamic coupons=[] omits hardcoded JOLDI10 hints and shows Apply coupon button
  const cartNoCouponHtml = renderToStaticMarkup(
    React.createElement(CartView, {
      cart,
      user: SAMPLE_USER,
      walletBalance: 1500,
      coupons: [],
      onUpdateQuantity: () => {},
      onRemoveItem: () => {},
      onClearCart: () => {},
      onApplyCoupon: () => {},
      onRemoveCoupon: () => {},
      onBackToStore: () => {},
      onGoToOrders: () => {},
      onGoToWallet: () => {},
      onRequestSignIn: () => {},
      onOrdersPlaced: () => {},
    })
  );
  assert.match(cartNoCouponHtml, /Apply coupon/);
  assert.match(cartNoCouponHtml, /Coupon code/);
  assert.doesNotMatch(cartNoCouponHtml, /Available codes:/);

  // CartView with dynamic coupon applied shows Remove coupon + discounted total
  const cartAppliedHtml = renderToStaticMarkup(
    React.createElement(CartView, {
      cart: { ...cart, couponCode: 'WELCOME10' },
      user: SAMPLE_USER,
      walletBalance: 1500,
      coupons: dynamicCoupons,
      userUsages: [],
      onUpdateQuantity: () => {},
      onRemoveItem: () => {},
      onClearCart: () => {},
      onApplyCoupon: () => {},
      onRemoveCoupon: () => {},
      onBackToStore: () => {},
      onGoToOrders: () => {},
      onGoToWallet: () => {},
      onRequestSignIn: () => {},
      onOrdersPlaced: () => {},
    })
  );
  assert.match(cartAppliedHtml, /WELCOME10/);
  assert.match(cartAppliedHtml, /Remove coupon/);
  assert.match(cartAppliedHtml, /-৳82/);
  assert.match(cartAppliedHtml, /738/);

  // CheckoutView Step 2 without coupon shows "Have a coupon? Click here to enter your code"
  const step2NoCouponHtml = renderToStaticMarkup(
    React.createElement(CheckoutView, {
      cart,
      user: SAMPLE_USER,
      profile: SAMPLE_PROFILE,
      walletBalance: 1500,
      coupons: dynamicCoupons,
      userUsages: [],
      initialStep: 2,
      onApplyCoupon: () => {},
      onRemoveCoupon: () => {},
      onBackToCart: () => {},
      onBackToStore: () => {},
      onGoToOrders: () => {},
      onGoToWallet: () => {},
      onRequestSignIn: () => {},
      onOrdersPlaced: () => {},
    })
  );
  assert.match(
    step2NoCouponHtml,
    /Have a coupon\? Click here to enter your code/
  );

  // CheckoutView Step 2 with applied coupon shows code, Remove coupon, and discounted total
  const step2AppliedHtml = renderToStaticMarkup(
    React.createElement(CheckoutView, {
      cart: { ...cart, couponCode: 'WELCOME10' },
      user: SAMPLE_USER,
      profile: SAMPLE_PROFILE,
      walletBalance: 1500,
      coupons: dynamicCoupons,
      userUsages: [],
      initialStep: 2,
      onApplyCoupon: () => {},
      onRemoveCoupon: () => {},
      onBackToCart: () => {},
      onBackToStore: () => {},
      onGoToOrders: () => {},
      onGoToWallet: () => {},
      onRequestSignIn: () => {},
      onOrdersPlaced: () => {},
    })
  );
  assert.match(step2AppliedHtml, /WELCOME10/);
  assert.match(step2AppliedHtml, /Remove coupon/);
  assert.match(step2AppliedHtml, /-৳82/);
  assert.match(step2AppliedHtml, /738/);

  // AdminCouponsSection renders empty state and populated table
  const emptyAdminCouponsHtml = renderToStaticMarkup(
    React.createElement(AdminCouponsSection, {
      coupons: [],
      loading: false,
    })
  );
  assert.match(emptyAdminCouponsHtml, /Coupon Management/);
  assert.match(emptyAdminCouponsHtml, /Add Coupon/);
  assert.match(emptyAdminCouponsHtml, /No coupons created yet/);

  const populatedAdminCouponsHtml = renderToStaticMarkup(
    React.createElement(AdminCouponsSection, {
      coupons: dynamicCoupons,
      loading: false,
    })
  );
  assert.match(populatedAdminCouponsHtml, /Code/);
  assert.match(populatedAdminCouponsHtml, /Type/);
  assert.match(populatedAdminCouponsHtml, /Value/);
  assert.match(populatedAdminCouponsHtml, /Used Count/);
  assert.match(populatedAdminCouponsHtml, /Active/);
  assert.match(populatedAdminCouponsHtml, /Expiry/);
  assert.match(populatedAdminCouponsHtml, /WELCOME10/);
  assert.match(populatedAdminCouponsHtml, /4 \/ 50/);

  // AdminOrdersSection shows couponCode + discountBdt
  const adminOrdersHtml = renderToStaticMarkup(
    React.createElement(AdminOrdersSection, {
      orders: [
        {
          id: 'ord_c1',
          orderNumber: 'JT-77210',
          userId: 'user-123',
          customerName: 'Rehan Ahmed',
          userEmail: 'rehan@example.com',
          productId: 'ff-diamond-bd',
          productTitle: 'Free Fire Diamond (BD)',
          packageId: 'ff-610',
          packageLabel: '610 Diamond',
          amountBdt: 738,
          couponCode: 'WELCOME10',
          discountBdt: 82,
          playerUid: '2448910532',
          zoneId: '',
          paymentMethod: 'bkash-personal',
          senderNumber: '01712345678',
          trxId: 'TRX990011',
          status: 'Pending',
          createdAtMs: Date.now(),
        } satisfies OrderRecord,
      ],
      onUpdateStatus: async () => {},
    })
  );
  assert.match(adminOrdersHtml, /WELCOME10/);
  assert.match(adminOrdersHtml, /-৳82/);
});
