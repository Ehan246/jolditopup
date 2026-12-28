import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { TopupProduct } from '../types/store';
import {
  addItemToCartState,
  allocateDiscountAcrossItems,
  calculateCartTotals,
  createCartItemFromSelection,
  createEmptyCartState,
  mergeCartStates,
  removeCartItemById,
  sanitizeCartState,
  updateCartItemQty,
  validateCouponForSubtotal,
} from './cartLogic';
import { CartView } from '../components/CartView';
import { Navbar } from '../components/Navbar';
import { ProductOrderView } from '../components/ProductOrderView';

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

const SECOND_PRODUCT: TopupProduct = {
  id: 'pubg-uc-global',
  slug: 'pubg-uc-global',
  title: 'PUBG Mobile UC',
  subtitle: 'Global Direct Top-Up',
  category: 'games',
  categoryLabel: 'All Games',
  deliverySpeed: '~30 Sec',
  inputKind: 'uid',
  inputLabel: 'Character ID',
  inputPlaceholder: 'Enter ID',
  accentFrom: '#0f172a',
  accentTo: '#334155',
  iconKey: 'uc',
  instructions: ['Enter Character ID'],
  packages: [{ id: 'uc-325', label: '325 UC', priceBdt: 490, isActive: true }],
};

test('cart state add, merge duplicate line, quantity update, and remove work cleanly', () => {
  let state = createEmptyCartState();
  const itemA = createCartItemFromSelection({
    product: SAMPLE_PRODUCT,
    pkg: SAMPLE_PRODUCT.packages[1],
    quantity: 1,
    playerUid: '198273645',
    nowMs: 1000,
  });

  state = addItemToCartState(state, itemA, 1000);
  assert.equal(state.items.length, 1);
  assert.equal(state.items[0].quantity, 1);

  // Adding same product + pkg + playerUid merges quantity instead of duplicating row
  state = addItemToCartState(
    state,
    createCartItemFromSelection({
      product: SAMPLE_PRODUCT,
      pkg: SAMPLE_PRODUCT.packages[1],
      quantity: 2,
      playerUid: '198273645',
      nowMs: 2000,
    }),
    2000
  );
  assert.equal(state.items.length, 1);
  assert.equal(state.items[0].quantity, 3);

  // Quantity update clamps within [1, 10]
  state = updateCartItemQty(state, state.items[0].id, 99, 3000);
  assert.equal(state.items[0].quantity, 10);
  state = updateCartItemQty(state, state.items[0].id, 0, 4000);
  assert.equal(state.items[0].quantity, 1);

  // Removing last item clears coupon code automatically
  state = { ...state, couponCode: 'JOLDI10' };
  state = removeCartItemById(state, state.items[0].id, 5000);
  assert.equal(state.items.length, 0);
  assert.equal(state.couponCode, '');
});

test('coupon validation and cart totals compute subtotal, discount, and total accurately', () => {
  const invalidCheck = validateCouponForSubtotal('NOPE99', 500);
  assert.equal(invalidCheck.valid, false);
  assert.match(invalidCheck.error ?? '', /invalid or expired/);

  const belowMinCheck = validateCouponForSubtotal('SAVE50', 410);
  assert.equal(belowMinCheck.valid, false);
  assert.match(belowMinCheck.error ?? '', /minimum subtotal/);

  const validPercent = validateCouponForSubtotal('JOLDI10', 900);
  assert.equal(validPercent.valid, true);
  assert.equal(validPercent.discountBdt, 90);

  let state = createEmptyCartState();
  state = addItemToCartState(
    state,
    createCartItemFromSelection({
      product: SAMPLE_PRODUCT,
      pkg: SAMPLE_PRODUCT.packages[1], // 410
      quantity: 1,
      playerUid: '111222333',
    })
  );
  state = addItemToCartState(
    state,
    createCartItemFromSelection({
      product: SECOND_PRODUCT,
      pkg: SECOND_PRODUCT.packages[0], // 490
      quantity: 1,
      playerUid: '5123456789',
    })
  );

  const totals = calculateCartTotals(state.items, 'joldi10');
  assert.equal(totals.itemCount, 2);
  assert.equal(totals.subtotalBdt, 900);
  assert.equal(totals.discountBdt, 90);
  assert.equal(totals.totalBdt, 810);
  assert.equal(totals.appliedCoupon?.code, 'JOLDI10');

  const allocated = allocateDiscountAcrossItems(state.items, totals.discountBdt);
  assert.equal(allocated.length, 2);
  const sumDiscount = allocated.reduce((s, a) => s + a.discountBdt, 0);
  const sumFinal = allocated.reduce((s, a) => s + a.finalAmountBdt, 0);
  assert.equal(sumDiscount, 90);
  assert.equal(sumFinal, 810);
  assert.ok(allocated.every((a) => a.finalAmountBdt >= 1));
});

test('mergeCartStates merges localStorage cart cleanly with account Firestore cart', () => {
  const itemLocal = createCartItemFromSelection({
    product: SAMPLE_PRODUCT,
    pkg: SAMPLE_PRODUCT.packages[0],
    quantity: 2,
    playerUid: '123456',
    nowMs: 1000,
  });
  const itemRemote = createCartItemFromSelection({
    product: SECOND_PRODUCT,
    pkg: SECOND_PRODUCT.packages[0],
    quantity: 1,
    playerUid: '654321',
    nowMs: 500,
  });

  const merged = mergeCartStates(
    { items: [itemLocal], couponCode: 'GAMER5', updatedAtMs: 1000 },
    { items: [itemRemote], couponCode: '', updatedAtMs: 500 }
  );

  assert.equal(merged.items.length, 2);
  assert.equal(merged.couponCode, 'GAMER5');

  const sanitized = sanitizeCartState({
    items: [itemLocal, { invalid: true }],
    couponCode: '  joldi10 ',
    updatedAtMs: 1234,
  });
  assert.equal(sanitized.items.length, 1);
  assert.equal(sanitized.couponCode, 'JOLDI10');
});

test('CartView renders dark theme with product list, coupon input, totals, and Proceed to checkout button', () => {
  const emptyHtml = renderToStaticMarkup(
    React.createElement(CartView, {
      cart: createEmptyCartState(),
      user: null,
      walletBalance: 0,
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
  assert.match(emptyHtml, /bg-\[var\(--card-bg-dark\)\]/);
  assert.match(emptyHtml, /Your cart is empty/);

  let state = createEmptyCartState();
  state = addItemToCartState(
    state,
    createCartItemFromSelection({
      product: SAMPLE_PRODUCT,
      pkg: SAMPLE_PRODUCT.packages[1],
      quantity: 2,
      playerUid: '198273645',
    })
  );
  state.couponCode = 'JOLDI10';

  const populatedHtml = renderToStaticMarkup(
    React.createElement(CartView, {
      cart: state,
      user: null,
      walletBalance: 0,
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
  assert.match(populatedHtml, /Free Fire Diamond \(BD\)/);
  assert.match(populatedHtml, /610 Diamond/);
  assert.match(populatedHtml, /Promo Coupon/);
  assert.match(populatedHtml, /Apply/);
  assert.match(populatedHtml, /Subtotal/);
  assert.match(populatedHtml, /Discount/);
  assert.match(populatedHtml, /Total/);
  assert.match(populatedHtml, /Proceed to checkout/);
  assert.match(populatedHtml, /820/);
  assert.match(populatedHtml, /-৳82/);
  assert.match(populatedHtml, /738/);
});

test('ProductOrderView renders single purple Place Order button without Add to Cart or Buy Now buttons and Navbar renders live cart count', () => {
  const pdpHtml = renderToStaticMarkup(
    React.createElement(ProductOrderView, {
      product: SAMPLE_PRODUCT,
      user: null,
      walletBalance: 0,
      onBack: () => {},
      onOrderCreated: () => {},
      onGoToOrders: () => {},
      onGoToWallet: () => {},
      onRequestSignIn: () => {},
      onAddToCart: () => {},
      onBuyNow: () => {},
    })
  );
  assert.doesNotMatch(pdpHtml, /Add to Cart/);
  assert.doesNotMatch(pdpHtml, /Buy Now/);
  assert.match(pdpHtml, /product-place-order-btn/);
  assert.match(pdpHtml, /disabled=""/);

  const loadedPdpHtml = renderToStaticMarkup(
    React.createElement(ProductOrderView, {
      product: { ...SAMPLE_PRODUCT, id: '' },
      user: null,
      walletBalance: 0,
      defaultPlayerUid: '2448910532',
      onBack: () => {},
      onOrderCreated: () => {},
      onGoToOrders: () => {},
      onGoToWallet: () => {},
      onRequestSignIn: () => {},
      onAddToCart: () => {},
      onBuyNow: () => {},
    })
  );
  assert.match(loadedPdpHtml, /Choose an option/);
  assert.match(loadedPdpHtml, /Choose an option to Order/);
  assert.match(loadedPdpHtml, /115 Diamond - ৳85/);
  assert.match(loadedPdpHtml, /disabled=""/);

  const navHtml = renderToStaticMarkup(
    React.createElement(Navbar, {
      activeView: 'cart',
      onNavigate: () => {},
      user: null,
      walletBalance: 0,
      cartCount: 4,
      authLoading: false,
      onSignIn: () => {},
      onSignOut: () => {},
      siteTitle: 'JoldiTopUp',
      logoUrl: '',
      faviconUrl: '',
    })
  );
  assert.match(navHtml, /Open cart \(4 items\)/);
  assert.match(navHtml, />4</);
});

test('ProductOrderView disables Place Order when required Player ID is missing and enables when option + Player ID are filled', () => {
  // Option selected but Empty Player ID -> button must be disabled
  const emptyUidHtml = renderToStaticMarkup(
    React.createElement(ProductOrderView, {
      product: { ...SAMPLE_PRODUCT, id: '' },
      user: null,
      walletBalance: 0,
      initialPackageId: 'ff-115',
      defaultPlayerUid: '',
      onBack: () => {},
      onOrderCreated: () => {},
      onGoToOrders: () => {},
      onGoToWallet: () => {},
      onRequestSignIn: () => {},
      onAddToCart: () => {},
      onBuyNow: () => {},
    })
  );
  assert.match(emptyUidHtml, /Place Order \(৳85\)/);
  assert.match(emptyUidHtml, /disabled=""/);
  assert.doesNotMatch(emptyUidHtml, /Add to Cart/);
  assert.doesNotMatch(emptyUidHtml, /Buy Now/);

  // Option selected + Valid Player ID provided via defaultPlayerUid -> button is enabled (not disabled)
  const filledUidHtml = renderToStaticMarkup(
    React.createElement(ProductOrderView, {
      product: { ...SAMPLE_PRODUCT, id: '' },
      user: null,
      walletBalance: 0,
      initialPackageId: 'ff-115',
      defaultPlayerUid: '2448910532',
      onBack: () => {},
      onOrderCreated: () => {},
      onGoToOrders: () => {},
      onGoToWallet: () => {},
      onRequestSignIn: () => {},
      onAddToCart: () => {},
      onBuyNow: () => {},
    })
  );
  assert.match(filledUidHtml, /Place Order \(৳85\)/);
  assert.doesNotMatch(filledUidHtml, /disabled=""/);
  assert.match(filledUidHtml, /bg-\[var\(--primary-color\)\]/);
});
