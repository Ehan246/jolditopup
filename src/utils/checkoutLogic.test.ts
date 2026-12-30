import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { User } from 'firebase/auth';
import { CheckoutView } from '../components/CheckoutView';
import { MyProfileView } from '../components/MyProfileView';
import { OrderSuccessView } from '../components/OrderSuccessView';
import { AdminPaymentGatewaySection } from '../components/admin/AdminPaymentGatewaySection';
import { AdminPaymentsSection } from '../components/admin/AdminPaymentsSection';
import { DEFAULT_SITE_SETTINGS } from '../services/realtimeCmsService';
import { normalizeSiteSettings } from './adminLogic';
import {
  normalizePaymentMethodsRtdb,
  validatePaymentMethodInput,
} from './paymentGatewayUtils';
import type {
  OrderRecord,
  PaymentMethodConfig,
  TopupProduct,
  UserProfile,
} from '../types/store';
import {
  addItemToCartState,
  createCartItemFromSelection,
  createEmptyCartState,
} from './cartLogic';
import {
  buildCheckoutPaymentOptions,
  buildDynamicPaymentOptions,
  buildInitialBillingDetails,
  CHECKOUT_STEPS,
  extractCartItemOrderDisplay,
  formatCountdownMmSs,
  formatDefaultSendMoneyInstruction,
  formatPaymentMethodLabel,
  interpolateGatewayInstructions,
  mergePrefilledBillingDetails,
  validateBillingDetails,
  validateSenderSubmission,
  validateStep2OrderReview,
  validateTrxIdSubmission,
} from './checkoutLogic';
import { validatePayment } from './orderLogic';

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
  defaultPubgUid: '5129048811',
  role: 'user',
  isBanned: false,
  walletBalance: 1200,
};

test('CHECKOUT_STEPS exposes 1 Billing -> 2 Order -> 3 Payment in order', () => {
  assert.deepEqual(
    CHECKOUT_STEPS.map((s) => ({ step: s.step, label: s.label })),
    [
      { step: 1, label: 'Billing' },
      { step: 2, label: 'Order' },
      { step: 3, label: 'Payment' },
    ]
  );
});

test('buildInitialBillingDetails pre-fills from profile and user, and merge preserves edited fields', () => {
  const prefill = buildInitialBillingDetails(SAMPLE_USER, SAMPLE_PROFILE);
  assert.deepEqual(prefill, {
    name: 'Rehan Ahmed',
    email: 'rehan@example.com',
    phone: '01712345678',
    address: 'House 12, Road 4, Mirpur 10, Dhaka',
  });

  const merged = mergePrefilledBillingDetails(
    { name: 'Custom Name', email: '', phone: '', address: '' },
    { name: true },
    prefill
  );
  assert.deepEqual(merged, {
    name: 'Custom Name',
    email: 'rehan@example.com',
    phone: '01712345678',
    address: 'House 12, Road 4, Mirpur 10, Dhaka',
  });
});

test('validateBillingDetails validates Name, Email, Phone, and Address cleanly', () => {
  const invalid = validateBillingDetails({
    name: 'A',
    email: 'bad-email',
    phone: '123',
    address: 'abc',
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.fieldErrors.name);
  assert.ok(invalid.fieldErrors.email);
  assert.ok(invalid.fieldErrors.phone);
  assert.ok(invalid.fieldErrors.address);

  const valid = validateBillingDetails({
    name: 'Rehan Ahmed',
    email: 'rehan@example.com',
    phone: '01712345678',
    address: 'Mirpur 10, Dhaka 1216',
  });
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.fieldErrors, {});
});

test('extractCartItemOrderDisplay extracts product, account type, account details, and quantity', () => {
  const uidItem = createCartItemFromSelection({
    product: SAMPLE_PRODUCT,
    pkg: SAMPLE_PRODUCT.packages[1],
    quantity: 2,
    playerUid: '2448910532',
    zoneId: '101',
  });
  const uidDisplay = extractCartItemOrderDisplay(uidItem);
  assert.equal(uidDisplay.productTitle, 'Free Fire Diamond (BD)');
  assert.equal(uidDisplay.packageLabel, '610 Diamond');
  assert.equal(uidDisplay.accountType, 'Player UID & Zone ID');
  assert.equal(uidDisplay.accountDetails, 'UID: 2448910532 · Zone: 101');
  assert.equal(uidDisplay.quantity, 2);
  assert.equal(uidDisplay.lineSubtotalBdt, 820);

  const accountItem = createCartItemFromSelection({
    product: SAMPLE_PRODUCT,
    pkg: SAMPLE_PRODUCT.packages[0],
    quantity: 1,
    playerUid: 'gamer@example.com',
    orderDetails: {
      'Account Type': 'Facebook Login',
      Email: 'gamer@example.com',
      Password: 'secret-value',
    },
  });
  const accDisplay = extractCartItemOrderDisplay(accountItem);
  assert.equal(accDisplay.accountType, 'Facebook Login');
  assert.match(accDisplay.accountDetails, /Email: gamer@example\.com/);
  assert.doesNotMatch(accDisplay.accountDetails, /secret-value/);
  assert.match(accDisplay.accountDetails, /Password: ••••••••/);
});

test('validateStep2OrderReview requires agreeing to terms, valid minimum order, and non-banned account', () => {
  const unchecked = validateStep2OrderReview({
    agreedToTerms: false,
    totalBdt: 500,
    minOrderBdt: 10,
  });
  assert.equal(unchecked.valid, false);
  assert.match(unchecked.error ?? '', /agree to the terms/i);

  const banned = validateStep2OrderReview({
    agreedToTerms: true,
    totalBdt: 500,
    minOrderBdt: 10,
    isBanned: true,
  });
  assert.equal(banned.valid, false);

  const belowMin = validateStep2OrderReview({
    agreedToTerms: true,
    totalBdt: 5,
    minOrderBdt: 50,
  });
  assert.equal(belowMin.valid, false);

  const ok = validateStep2OrderReview({
    agreedToTerms: true,
    totalBdt: 500,
    minOrderBdt: 10,
  });
  assert.equal(ok.valid, true);
});

test('buildCheckoutPaymentOptions returns bKash Personal, Nagad, Rocket, Bangla QR, Bank Transfer with live overrides', () => {
  const options = buildCheckoutPaymentOptions([
    {
      id: 'bkash',
      name: 'bKash',
      accountType: 'Merchant',
      merchantNumber: '01700-998877',
      colorClass: 'bg-rose-600',
      badgeText: 'bK',
      isActive: true,
    },
  ]);

  assert.deepEqual(
    options.map((o) => o.displayLabel),
    ['bKash Personal', 'Nagad', 'Rocket', 'Bangla QR', 'Bank Transfer']
  );
  assert.equal(options[0].merchantNumber, '01700-998877');
  assert.equal(formatPaymentMethodLabel('bangla_qr'), 'Bangla QR');
  assert.equal(formatPaymentMethodLabel('bank_transfer'), 'Bank Transfer');
});

test('CheckoutView renders auth gate for guests, empty cart fallback, and all 3 steps with pre-filled profile data', () => {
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
  cart.couponCode = 'JOLDI10';

  const guestHtml = renderToStaticMarkup(
    React.createElement(CheckoutView, {
      cart,
      user: null,
      profile: SAMPLE_PROFILE,
      walletBalance: 0,
      onBackToCart: () => {},
      onBackToStore: () => {},
      onGoToOrders: () => {},
      onGoToWallet: () => {},
      onRequestSignIn: () => {},
      onOrdersPlaced: () => {},
    })
  );
  assert.match(guestHtml, /Sign in to continue checkout/);

  const emptyHtml = renderToStaticMarkup(
    React.createElement(CheckoutView, {
      cart: createEmptyCartState(),
      user: SAMPLE_USER,
      profile: SAMPLE_PROFILE,
      walletBalance: 1200,
      onBackToCart: () => {},
      onBackToStore: () => {},
      onGoToOrders: () => {},
      onGoToWallet: () => {},
      onRequestSignIn: () => {},
      onOrdersPlaced: () => {},
    })
  );
  assert.match(emptyHtml, /Your cart is empty/);

  const step1Html = renderToStaticMarkup(
    React.createElement(CheckoutView, {
      cart,
      user: SAMPLE_USER,
      profile: SAMPLE_PROFILE,
      walletBalance: 1200,
      initialStep: 1,
      onBackToCart: () => {},
      onBackToStore: () => {},
      onGoToOrders: () => {},
      onGoToWallet: () => {},
      onRequestSignIn: () => {},
      onOrdersPlaced: () => {},
    })
  );
  assert.match(step1Html, /Billing/);
  assert.match(step1Html, /Order/);
  assert.match(step1Html, /Payment/);
  assert.match(step1Html, /Billing Details/);
  assert.match(step1Html, /Pre-filled from your profile/);
  assert.match(step1Html, /Rehan Ahmed/);
  assert.match(step1Html, /rehan@example\.com/);
  assert.match(step1Html, /01712345678/);
  assert.match(step1Html, /House 12, Road 4, Mirpur 10, Dhaka/);
  assert.match(step1Html, />Next</);

  const step2Html = renderToStaticMarkup(
    React.createElement(CheckoutView, {
      cart,
      user: SAMPLE_USER,
      profile: SAMPLE_PROFILE,
      walletBalance: 1200,
      initialStep: 2,
      onBackToCart: () => {},
      onBackToStore: () => {},
      onGoToOrders: () => {},
      onGoToWallet: () => {},
      onRequestSignIn: () => {},
      onOrdersPlaced: () => {},
    })
  );
  assert.match(step2Html, /Your order/);
  assert.match(step2Html, /Billing To/);
  assert.match(step2Html, /Product/);
  assert.match(step2Html, /Free Fire Diamond \(BD\)/);
  assert.match(step2Html, /Account type/);
  assert.match(step2Html, /Direct UID Top-Up/);
  assert.match(step2Html, /Account details/);
  assert.match(step2Html, /UID: 2448910532/);
  assert.match(step2Html, /Quantity/);
  assert.match(step2Html, /Subtotal/);
  assert.match(step2Html, /Coupon discount/);
  assert.match(step2Html, /JOLDI10/);
  assert.match(step2Html, /Total/);
  assert.match(step2Html, /738/);
  assert.match(step2Html, /I agree to terms/);
  assert.match(step2Html, /type="checkbox"/);
  assert.match(step2Html, /Previous/);
  assert.match(step2Html, /Back to cart/);
  assert.match(step2Html, /Place order/);

  const step3Methods: PaymentMethodConfig[] = [
    {
      id: 'bkash-personal',
      name: 'bKash Personal',
      type: 'mfs',
      logoUrl: '',
      number: '01700000001',
      accountName: 'Test Store',
      instructions: 'Send money',
      shortDescription: 'Send Money',
      active: true,
      order: 1,
    },
    {
      id: 'nagad-personal',
      name: 'Nagad Personal',
      type: 'mfs',
      logoUrl: '',
      number: '01800000002',
      accountName: 'Test Store',
      instructions: 'Send money',
      shortDescription: 'Send Money',
      active: true,
      order: 2,
    },
    {
      id: 'rocket',
      name: 'Rocket',
      type: 'mfs',
      logoUrl: '',
      number: '01700000003',
      accountName: 'Test Store',
      instructions: 'Send money',
      shortDescription: 'DBBL Rocket',
      active: true,
      order: 3,
    },
    {
      id: 'bangla_qr',
      name: 'Bangla QR',
      type: 'qr',
      logoUrl: '',
      qrImageUrl: 'https://res.cloudinary.com/demo/image/upload/bangla-qr.png',
      number: 'TEST-QR-001',
      accountName: 'Test Store QR',
      instructions: 'Scan QR',
      shortDescription: 'Scan & Pay',
      active: true,
      order: 4,
    },
    {
      id: 'bank_transfer',
      name: 'Bank Transfer',
      type: 'bank',
      logoUrl: '',
      number: '1403892014001',
      accountName: 'Test Store Bank',
      instructions: 'Transfer via NPSB',
      shortDescription: 'NPSB Instant',
      active: true,
      order: 5,
    },
  ];

  const step3Html = renderToStaticMarkup(
    React.createElement(CheckoutView, {
      cart,
      user: SAMPLE_USER,
      profile: SAMPLE_PROFILE,
      walletBalance: 1200,
      paymentMethods: step3Methods,
      initialStep: 3,
      onBackToCart: () => {},
      onBackToStore: () => {},
      onGoToOrders: () => {},
      onGoToWallet: () => {},
      onRequestSignIn: () => {},
      onOrdersPlaced: () => {},
    })
  );
  assert.match(step3Html, /Payment Options/);
  assert.match(step3Html, /All Options/);
  assert.match(step3Html, />MFS</);
  assert.match(step3Html, />Bank Transfer</);
  assert.doesNotMatch(step3Html, /role="tab"[^>]*>Bangla QR</);
  assert.match(step3Html, /Wallet/);
  assert.match(step3Html, /1,200/);
  assert.match(step3Html, /bKash Personal/);
  assert.match(step3Html, /Nagad/);
  assert.match(step3Html, /Rocket/);
  assert.match(step3Html, /Bangla QR/);
  assert.match(step3Html, /Bank Transfer/);
  assert.match(step3Html, /Select a payment option above/);
  assert.match(step3Html, /data-testid="checkout-place-order"[^>]*disabled=""|disabled=""[^>]*data-testid="checkout-place-order"/);
  assert.match(step3Html, /Pay 738 BDT/);
  assert.match(step3Html, /Cancel and return to merchant/);

  const walletSelectedHtml = renderToStaticMarkup(
    React.createElement(CheckoutView, {
      cart,
      user: SAMPLE_USER,
      profile: SAMPLE_PROFILE,
      walletBalance: 1200,
      initialStep: 3,
      initialPaymentMethod: 'wallet',
      onBackToCart: () => {},
      onBackToStore: () => {},
      onGoToOrders: () => {},
      onGoToWallet: () => {},
      onRequestSignIn: () => {},
      onOrdersPlaced: () => {},
    })
  );
  assert.match(walletSelectedHtml, /data-testid="payment-option-wallet"[^>]*aria-pressed="true"|aria-pressed="true"[^>]*data-testid="payment-option-wallet"/);
  assert.match(walletSelectedHtml, /Pay from Joldi Wallet/);
  assert.doesNotMatch(walletSelectedHtml, /data-testid="checkout-place-order"[^>]*disabled=""/);

  const guestStep3Html = renderToStaticMarkup(
    React.createElement(OrderSuccessView, {
      orders: [
        {
          id: 'ord_test_1',
          orderNumber: 'JT-88912',
          userId: 'user-123',
          customerName: 'Rehan Ahmed',
          productId: 'ff-diamond-bd',
          productTitle: 'Free Fire Diamond (BD)',
          packageId: 'ff-610',
          packageLabel: '2X 610 Diamond',
          amountBdt: 738,
          playerUid: '2448910532',
          zoneId: '',
          paymentMethod: 'bank_transfer',
          senderNumber: '1403892014999',
          trxId: 'NPSB99210',
          status: 'Pending',
          createdAtMs: Date.now(),
        } satisfies OrderRecord,
      ],
      billing: {
        name: 'Rehan Ahmed',
        email: 'rehan@example.com',
        phone: '01712345678',
        address: 'House 12, Road 4, Mirpur 10, Dhaka',
      },
      onGoToOrders: () => {},
      onContinueShopping: () => {},
    })
  );
  assert.match(guestStep3Html, /JT-88912/);
  assert.match(guestStep3Html, /Pending/);
  assert.match(guestStep3Html, /Bank Transfer/);
  assert.match(guestStep3Html, /1403892014999/);
  assert.match(guestStep3Html, /NPSB99210/);
  assert.match(guestStep3Html, /738/);

  const profileHtml = renderToStaticMarkup(
    React.createElement(MyProfileView, {
      user: SAMPLE_USER,
      profile: SAMPLE_PROFILE,
      ordersCount: 2,
      openTicketsCount: 0,
      onProfileUpdated: () => {},
      onRequestSignIn: () => {},
      onSwitchTab: () => {},
    })
  );
  assert.match(profileHtml, /Billing Address/);
  assert.match(profileHtml, /House 12, Road 4, Mirpur 10, Dhaka/);
});

test('buildDynamicPaymentOptions filters inactive/wallet methods, sorts by order, formats timer & instructions', () => {
  const customMethods: PaymentMethodConfig[] = [
    {
      id: 'bank-brac',
      name: 'BRAC Bank Transfer',
      type: 'bank',
      logoUrl: '',
      number: '1501204920193',
      accountName: 'JoldiTopUp Ltd',
      instructions: 'Transfer {amount} BDT to {accountName} ({number}).',
      shortDescription: 'NPSB instant transfer',
      active: true,
      order: 3,
    },
    {
      id: 'hidden-method',
      name: 'Hidden Gateway',
      type: 'mfs',
      logoUrl: '',
      number: '01700000000',
      accountName: 'Hidden',
      instructions: 'Hidden',
      shortDescription: 'Hidden',
      active: false,
      order: 0,
    },
    {
      id: 'bkash-personal',
      name: 'bKash Personal',
      type: 'mfs',
      logoUrl: '',
      number: '01719466129',
      accountName: 'JoldiTopUp',
      instructions: 'Open bKash app, Send Money ৳{total} BDT to {number}.',
      shortDescription: 'Send Money — within 15 mins',
      active: true,
      order: 1,
    },
    {
      id: 'wallet',
      name: 'Joldi Wallet',
      type: 'wallet',
      logoUrl: '',
      number: '',
      accountName: 'Joldi Wallet',
      instructions: 'Instant wallet pay',
      shortDescription: 'Instant',
      active: true,
      order: 0,
    },
  ];

  const dynamicOpts = buildDynamicPaymentOptions(customMethods);
  assert.deepEqual(
    dynamicOpts.map((o) => o.id),
    ['bkash-personal', 'bank-brac']
  );
  assert.equal(formatPaymentMethodLabel('bkash-personal', customMethods), 'bKash Personal');
  assert.equal(formatPaymentMethodLabel('bank-brac', customMethods), 'BRAC Bank Transfer');

  assert.equal(
    interpolateGatewayInstructions(customMethods[2].instructions, {
      amount: 738,
      methodName: 'bKash Personal',
      number: '01719466129',
      accountName: 'JoldiTopUp',
    }),
    'Open bKash app, Send Money ৳738 BDT to 01719466129.'
  );
  assert.equal(formatCountdownMmSs(3600), '60:00');
  assert.equal(formatCountdownMmSs(65), '01:05');
  assert.equal(formatCountdownMmSs(-10), '00:00');
});

test('CheckoutView Step 3 renders dynamic gateway details, insufficient wallet fallback, loading skeletons, and AdminPaymentsSection labels', () => {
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

  const configuredMethods: PaymentMethodConfig[] = [
    {
      id: 'bkash-personal',
      name: 'bKash Personal',
      type: 'mfs',
      logoUrl: '',
      number: '01719466129',
      accountName: 'JoldiTopUp Merchant',
      instructions: 'Send exactly ৳{total} BDT to {number} via Send Money.',
      shortDescription: 'Send Money within 15 minutes',
      active: true,
      order: 1,
    },
    {
      id: 'nagad-merchant',
      name: 'Nagad Merchant',
      type: 'mfs',
      logoUrl: '',
      number: '01811223344',
      accountName: 'JoldiTopUp Ltd',
      instructions: 'Payment ৳{total} to {number}.',
      shortDescription: 'Merchant payment',
      active: true,
      order: 2,
    },
  ];

  const loadingHtml = renderToStaticMarkup(
    React.createElement(CheckoutView, {
      cart,
      user: SAMPLE_USER,
      profile: SAMPLE_PROFILE,
      walletBalance: 100,
      paymentMethods: configuredMethods,
      paymentMethodsLoading: true,
      initialStep: 3,
      onBackToCart: () => {},
      onBackToStore: () => {},
      onGoToOrders: () => {},
      onGoToWallet: () => {},
      onRequestSignIn: () => {},
      onOrdersPlaced: () => {},
    })
  );
  assert.match(loadingHtml, /Loading payment methods/);
  assert.match(loadingHtml, /data-testid="payment-methods-skeleton"/);

  assert.equal(
    formatDefaultSendMoneyInstruction('bKash Personal', 820),
    'Open your bKash Personal app, choose Send Money, then send exactly ৳820 BDT.'
  );
  assert.equal(validateSenderSubmission('bkash-personal', '0171', 'mfs').valid, false);
  assert.equal(validateSenderSubmission('bkash-personal', '01712345678', 'mfs').valid, true);
  assert.equal(validateSenderSubmission('bank_transfer', '123', 'bank').valid, false);
  assert.equal(validateSenderSubmission('bank_transfer', '1403892014999', 'bank').valid, true);
  assert.equal(validateTrxIdSubmission('ab').valid, false);
  assert.equal(validateTrxIdSubmission('BKX99120A').valid, true);

  const stage1SenderHtml = renderToStaticMarkup(
    React.createElement(CheckoutView, {
      cart,
      user: SAMPLE_USER,
      profile: SAMPLE_PROFILE,
      walletBalance: 100,
      paymentMethods: configuredMethods,
      paymentMethodsLoading: false,
      initialStep: 3,
      initialPaymentMethod: 'bkash-personal',
      initialSenderSubmitted: false,
      onBackToCart: () => {},
      onBackToStore: () => {},
      onGoToOrders: () => {},
      onGoToWallet: () => {},
      onGoToSupport: () => {},
      onRequestSignIn: () => {},
      onOrdersPlaced: () => {},
    })
  );
  assert.match(stage1SenderHtml, /Insufficient/);
  assert.match(stage1SenderHtml, /bKash Personal/);
  assert.match(stage1SenderHtml, /Nagad Merchant/);
  assert.match(stage1SenderHtml, /data-testid="sender-number-step"/);
  assert.match(stage1SenderHtml, /id="checkout-sender-number"/);
  assert.match(stage1SenderHtml, /Continue to Payment Instructions/);
  assert.doesNotMatch(stage1SenderHtml, /SEND MONEY TO THIS NUMBER/);
  assert.doesNotMatch(stage1SenderHtml, /SEND EXACTLY/);
  assert.doesNotMatch(stage1SenderHtml, /id="checkout-trx-id"/);
  assert.match(stage1SenderHtml, /data-testid="checkout-place-order"[^>]*disabled=""|disabled=""[^>]*data-testid="checkout-place-order"/);
  assert.match(stage1SenderHtml, /Pay 820 BDT/);

  const stage2InstructionHtml = renderToStaticMarkup(
    React.createElement(CheckoutView, {
      cart,
      user: SAMPLE_USER,
      profile: SAMPLE_PROFILE,
      walletBalance: 100,
      paymentMethods: configuredMethods,
      paymentMethodsLoading: false,
      initialStep: 3,
      initialPaymentMethod: 'bkash-personal',
      initialSenderSubmitted: true,
      onBackToCart: () => {},
      onBackToStore: () => {},
      onGoToOrders: () => {},
      onGoToWallet: () => {},
      onGoToSupport: () => {},
      onRequestSignIn: () => {},
      onOrdersPlaced: () => {},
    })
  );
  assert.match(stage2InstructionHtml, /data-testid="payment-instruction-page"/);
  assert.match(
    stage2InstructionHtml,
    /Open your bKash Personal app, choose Send Money, then send exactly ৳820 BDT\./
  );
  assert.match(stage2InstructionHtml, /SEND MONEY TO THIS NUMBER/);
  assert.match(stage2InstructionHtml, /01719466129/);
  assert.match(stage2InstructionHtml, /JoldiTopUp Merchant/);
  assert.match(stage2InstructionHtml, /Copy Number/);
  assert.match(stage2InstructionHtml, /SEND EXACTLY/);
  assert.match(stage2InstructionHtml, /৳820 BDT/);
  assert.match(stage2InstructionHtml, /Copy Amount/);
  assert.match(stage2InstructionHtml, /Waiting for your payment\.\.\./);
  assert.match(stage2InstructionHtml, /60:00/);
  assert.match(stage2InstructionHtml, /id="checkout-trx-id"/);
  assert.match(stage2InstructionHtml, /Submit Transaction ID/);
  assert.match(stage2InstructionHtml, /Cancel and return to merchant/);
  assert.match(stage2InstructionHtml, /Need help\?/);
  assert.match(stage2InstructionHtml, /Pay 820 BDT/);

  const adminPaymentsHtml = renderToStaticMarkup(
    React.createElement(AdminPaymentsSection, {
      orders: [
        {
          id: 'ord_dyn_1',
          orderNumber: 'JT-90001',
          userId: 'user-123',
          customerName: 'Rehan Ahmed',
          userEmail: 'rehan@example.com',
          productId: 'ff-diamond-bd',
          productTitle: 'Free Fire Diamond (BD)',
          packageId: 'ff-610',
          packageLabel: '610 Diamond',
          amountBdt: 820,
          playerUid: '2448910532',
          zoneId: '',
          paymentMethod: 'bkash-personal',
          senderNumber: '01712345678',
          trxId: 'BKX99120A',
          status: 'Pending',
          createdAtMs: Date.now(),
        },
      ],
      deposits: [],
      paymentMethods: configuredMethods,
      onApproveOrderPayment: async () => {},
      onRejectOrderPayment: async () => {},
      onVerifyDeposit: async () => {},
    })
  );
  assert.match(adminPaymentsHtml, /data-testid="admin-payments-table"/);
  assert.match(adminPaymentsHtml, /Payment Method/);
  assert.match(adminPaymentsHtml, /Sender Number/);
  assert.match(adminPaymentsHtml, /TrxID/);
  assert.match(adminPaymentsHtml, /bKash Personal/);
  assert.match(adminPaymentsHtml, /BKX99120A/);
  assert.match(adminPaymentsHtml, /01712345678/);
  assert.match(adminPaymentsHtml, /Pending/);
  assert.match(adminPaymentsHtml, /Approve/);
  assert.match(adminPaymentsHtml, /Reject/);

  const gatewaySectionHtml = renderToStaticMarkup(
    React.createElement(AdminPaymentGatewaySection, {
      paymentMethods: configuredMethods,
      onSavePaymentMethods: async () => {},
      onSavePaymentGateways: async () => {},
    })
  );
  assert.match(gatewaySectionHtml, /Payment Gateway Settings/);
  assert.match(gatewaySectionHtml, /Add Payment Method/);
  assert.match(gatewaySectionHtml, /data-testid="payment-gateways-table"/);
  assert.match(gatewaySectionHtml, /bKash Personal/);
  assert.match(gatewaySectionHtml, /01719466129/);
  assert.match(gatewaySectionHtml, /JoldiTopUp Merchant/);
  assert.match(gatewaySectionHtml, /Edit/);
  assert.match(gatewaySectionHtml, /Delete/);
  assert.match(gatewaySectionHtml, /Active/);
});

test('RTDB settings/paymentGateways array normalization & validation keep array isolated from automatedGateways', () => {
  const normalized = normalizePaymentMethodsRtdb(
    [
      {
        id: 'city-bank',
        name: 'City Bank Transfer',
        type: 'bank',
        logoUrl: 'https://res.cloudinary.com/demo/image/upload/bank.png',
        number: '1403892014001',
        accountName: 'JoldiTopUp Ltd',
        instructions: 'Send via NPSB',
        shortDescription: 'Instant bank transfer',
        active: true,
        order: 2,
      },
      {
        id: 'bkash-personal',
        name: 'bKash Personal',
        type: 'mfs',
        logoUrl: 'https://res.cloudinary.com/demo/image/upload/bkash.png',
        number: '01798440210',
        accountName: 'JoldiTopUp',
        instructions: 'Send Money',
        shortDescription: 'Within 15 minutes',
        active: false,
        order: 1,
      },
    ],
    true
  );

  assert.deepEqual(
    normalized.map((m) => m.id),
    ['bkash-personal', 'city-bank']
  );
  assert.equal(normalized[0].active, false);
  assert.equal(normalized[1].type, 'bank');

  const checkDup = validatePaymentMethodInput(
    {
      id: 'bkash-personal',
      name: 'Duplicate bKash',
      type: 'mfs',
      number: '01700000000',
      accountName: 'Test',
      instructions: '',
      shortDescription: '',
    },
    normalized
  );
  assert.equal(checkDup.valid, false);

  const site = normalizeSiteSettings(
    {
      paymentGateways: normalized,
      automatedGateways: {
        sslcommerzEnabled: true,
        sslcommerzStoreId: 'joldistore',
      },
    },
    DEFAULT_SITE_SETTINGS
  );
  assert.equal(site.paymentGateways?.sslcommerzEnabled, true);
  assert.equal(site.paymentGateways?.sslcommerzStoreId, 'joldistore');
});

test('EmonPay payment option renders in CheckoutView, AdminPaymentGatewaySection toggle, PaymentSuccessView, and AdminPaymentTransactionsSection', async () => {
  assert.equal(formatPaymentMethodLabel('emonpay'), 'JoldiTopUp Automatic Gateway');
  assert.equal(validateSenderSubmission('emonpay', '').valid, true);
  assert.equal(validatePayment('emonpay', 500, 0, '', '').valid, true);

  const { PaymentSuccessView } = await import('../components/PaymentSuccessView');
  const { AdminPaymentTransactionsSection } = await import(
    '../components/admin/AdminPaymentTransactionsSection'
  );

  let sampleCart = createEmptyCartState();
  sampleCart = addItemToCartState(
    sampleCart,
    createCartItemFromSelection({
      product: SAMPLE_PRODUCT,
      pkg: SAMPLE_PRODUCT.packages[1],
      quantity: 2,
      playerUid: '2448910532',
    })
  );
  const testPaymentMethods: PaymentMethodConfig[] = [
    {
      id: 'bkash-personal',
      name: 'bKash Personal',
      type: 'mfs',
      logoUrl: '',
      number: '01719466129',
      accountName: 'JoldiTopUp Merchant',
      instructions: 'Send exactly ৳{total} BDT to {number}.',
      shortDescription: 'Send Money',
      active: true,
      order: 1,
    },
  ];

  const checkoutWithEmonPayHtml = renderToStaticMarkup(
    React.createElement(CheckoutView, {
      cart: sampleCart,
      user: SAMPLE_USER,
      profile: SAMPLE_PROFILE,
      walletBalance: 0,
      paymentMethods: testPaymentMethods,
      automatedGateways: {
        ...DEFAULT_SITE_SETTINGS.paymentGateways!,
        emonpayEnabled: true,
      },
      initialStep: 3,
      initialBilling: {
        name: 'Rehan Ahmed',
        email: 'rehan@example.com',
        phone: '01712345678',
        address: 'Dhaka',
      },
      initialPaymentMethod: 'emonpay',
      onBackToCart: () => {},
      onBackToStore: () => {},
      onGoToOrders: () => {},
      onGoToWallet: () => {},
      onRequestSignIn: () => {},
      onOrdersPlaced: () => {},
    })
  );
  assert.match(checkoutWithEmonPayHtml, /data-testid="payment-option-emonpay"/);
  assert.match(checkoutWithEmonPayHtml, /data-testid="emonpay-payment-panel"/);
  assert.match(checkoutWithEmonPayHtml, /Pay 820 BDT with JoldiTopUp Automatic Gateway/);
  assert.doesNotMatch(checkoutWithEmonPayHtml, /data-testid="sender-number-step"/);

  const gatewayAdminHtml = renderToStaticMarkup(
    React.createElement(AdminPaymentGatewaySection, {
      paymentMethods: testPaymentMethods,
      paymentGateways: {
        ...DEFAULT_SITE_SETTINGS.paymentGateways!,
        emonpayEnabled: true,
      },
      onSavePaymentMethods: async () => {},
      onSavePaymentGateways: async () => {},
    })
  );
  assert.match(gatewayAdminHtml, /JoldiTopUp Automatic Gateway/);
  assert.match(gatewayAdminHtml, /data-testid="emonpay-admin-toggle"/);
  assert.match(gatewayAdminHtml, /\/api\/emonpay\/webhook/);

  const paymentSuccessMissingHtml = renderToStaticMarkup(
    React.createElement(PaymentSuccessView, {
      user: SAMPLE_USER,
      authLoading: false,
      onPaymentVerified: () => {},
      onRequestSignIn: () => {},
      onGoToOrders: () => {},
      onBackToCheckout: () => {},
      onContinueShopping: () => {},
    })
  );
  assert.match(paymentSuccessMissingHtml, /data-testid="payment-success-missing"/);

  const txnsHtml = renderToStaticMarkup(
    React.createElement(AdminPaymentTransactionsSection, {
      transactions: [
        {
          id: 'ord_mp_1',
          orderId: 'ord_mp_1',
          orderNumber: 'JT-MP-9001',
          userId: 'u_1',
          userEmail: 'rehan@example.com',
          customerName: 'Rehan',
          gateway: 'emonpay',
          paymentMethod: 'emonpay',
          amountBdt: 395,
          paidAmount: 395,
          paymentTxnId: 'MP-TX-9911',
          status: 'Processing',
          createdAtMs: Date.now(),
        },
      ],
      onRefresh: () => {},
    })
  );
  assert.match(txnsHtml, /Payment Transactions/);
  assert.match(txnsHtml, /JT-MP-9001/);
  assert.match(txnsHtml, /MP-TX-9911/);
});

test('AdminPaymentTransactionsSection displays backend txnId, customerEmail, and status fallbacks', async () => {
  const { AdminPaymentTransactionsSection } = await import(
    '../components/admin/AdminPaymentTransactionsSection'
  );
  const html = renderToStaticMarkup(
    React.createElement(AdminPaymentTransactionsSection, {
      transactions: [
        {
          id: 'ord_live_1',
          orderId: 'ord_live_1',
          orderNumber: 'JT-LIVE-101',
          userId: 'u_1',
          customerEmail: 'livebuyer@example.com',
          customerName: 'Live Buyer',
          gateway: 'emonpay',
          paymentMethod: 'emonpay',
          amountBdt: 500,
          paidAmount: 500,
          txnId: 'EP-TXN-7788',
          status: 'Completed',
          createdAtMs: Date.now(),
        },
        {
          id: 'ord_fail_1',
          orderId: 'ord_fail_1',
          orderNumber: 'JT-FAIL-102',
          userId: 'u_2',
          customerEmail: 'failedbuyer@example.com',
          customerName: 'Failed Buyer',
          gateway: 'emonpay',
          paymentMethod: 'emonpay',
          amountBdt: 250,
          status: 'Failed',
          failureReason: 'Gateway timeout',
          createdAtMs: Date.now(),
        },
        {
          id: 'ord_pend_1',
          orderId: 'ord_pend_1',
          orderNumber: 'JT-PEND-103',
          userId: 'u_3',
          customerEmail: 'pending@example.com',
          customerName: 'Pending Buyer',
          gateway: 'emonpay',
          paymentMethod: 'emonpay',
          amountBdt: 100,
          status: 'Pending',
          createdAtMs: Date.now(),
        },
      ],
      onRefresh: () => {},
    })
  );

  assert.match(html, /EP-TXN-7788/);
  assert.match(html, /livebuyer@example\.com/);
  assert.match(html, /failedbuyer@example\.com/);
  assert.match(html, /Completed/);
  assert.match(html, /Failed/);
  // Only the single Pending transaction should display "Awaiting callback"
  const awaitingMatches = html.match(/Awaiting callback/g) ?? [];
  assert.equal(awaitingMatches.length, 1);
});

test('AdminPaymentsSection excludes emonpay and wallet orders and uses Paid approval lifecycle copy', async () => {
  const { isManualPaymentOrder } = await import('./adminLogic');
  const { AdminPaymentsSection } = await import('../components/admin/AdminPaymentsSection');

  assert.equal(isManualPaymentOrder({ paymentMethod: 'bkash' }), true);
  assert.equal(isManualPaymentOrder({ paymentMethod: 'nagad-personal' }), true);
  assert.equal(isManualPaymentOrder({ paymentMethod: 'wallet' }), false);
  assert.equal(isManualPaymentOrder({ paymentMethod: 'emonpay' }), false);
  assert.equal(isManualPaymentOrder({ paymentMethod: 'EmonPay' }), false);

  const now = Date.now();
  const html = renderToStaticMarkup(
    React.createElement(AdminPaymentsSection, {
      orders: [
        {
          id: 'ord_manual_1',
          orderNumber: 'JT-MAN-101',
          userId: 'u_1',
          customerName: 'Manual Customer',
          userEmail: 'manual@example.com',
          productId: 'ff-diamond-bd',
          productTitle: 'Free Fire',
          packageId: 'ff-115',
          packageLabel: '115 DM',
          amountBdt: 85,
          playerUid: '11223344',
          zoneId: '',
          paymentMethod: 'bkash',
          senderNumber: '01711112222',
          trxId: 'TRXMAN101',
          status: 'Pending',
          createdAtMs: now,
        },
        {
          id: 'ord_auto_1',
          orderNumber: 'JT-AUTO-202',
          userId: 'u_2',
          customerName: 'Auto Customer',
          userEmail: 'auto@example.com',
          productId: 'ff-diamond-bd',
          productTitle: 'Free Fire',
          packageId: 'ff-115',
          packageLabel: '115 DM',
          amountBdt: 85,
          playerUid: '55667788',
          zoneId: '',
          paymentMethod: 'emonpay',
          senderNumber: '',
          trxId: 'EP-TX-999',
          status: 'Pending',
          createdAtMs: now,
        },
        {
          id: 'ord_wallet_1',
          orderNumber: 'JT-WAL-303',
          userId: 'u_3',
          customerName: 'Wallet Customer',
          userEmail: 'wallet@example.com',
          productId: 'ff-diamond-bd',
          productTitle: 'Free Fire',
          packageId: 'ff-115',
          packageLabel: '115 DM',
          amountBdt: 85,
          playerUid: '99887766',
          zoneId: '',
          paymentMethod: 'wallet',
          senderNumber: '',
          trxId: '',
          status: 'Pending',
          createdAtMs: now,
        },
      ],
      deposits: [],
      onApproveOrderPayment: async () => {},
      onRejectOrderPayment: async () => {},
      onVerifyDeposit: async () => {},
    })
  );

  assert.match(html, /JT-MAN-101/);
  assert.doesNotMatch(html, /JT-AUTO-202/);
  assert.doesNotMatch(html, /JT-WAL-303/);
  assert.match(html, /Pending Verification \(1\)/);
  assert.match(html, /Approve \(Paid\)/);
});

test('CheckoutView renders uploaded QR image for QR payment and hides QR methods without a configured image', () => {
  let cart = createEmptyCartState();
  cart = addItemToCartState(
    cart,
    createCartItemFromSelection({
      product: SAMPLE_PRODUCT,
      pkg: SAMPLE_PRODUCT.packages[0],
      quantity: 1,
      playerUid: '2448910532',
    })
  );

  const methodsWithAndWithoutQr: PaymentMethodConfig[] = [
    {
      id: 'qr-with-image',
      name: 'Bangla QR Verified',
      type: 'qr',
      logoUrl: '',
      qrImageUrl: 'https://res.cloudinary.com/demo/image/upload/store-qr.png',
      number: 'QR-MERCHANT-1',
      accountName: 'JoldiTopUp QR',
      instructions: 'Scan the QR and pay ৳{total}.',
      shortDescription: 'Scan to pay',
      active: true,
      order: 1,
    },
    {
      id: 'qr-no-image',
      name: 'Unconfigured QR',
      type: 'qr',
      logoUrl: '',
      number: 'QR-MISSING-IMG',
      accountName: 'Missing QR',
      instructions: 'Should stay hidden',
      shortDescription: 'Hidden',
      active: true,
      order: 2,
    },
  ];

  const dynamicOpts = buildDynamicPaymentOptions(methodsWithAndWithoutQr);
  assert.deepEqual(
    dynamicOpts.map((o) => o.id),
    ['qr-with-image']
  );

  const qrStage2Html = renderToStaticMarkup(
    React.createElement(CheckoutView, {
      cart,
      user: SAMPLE_USER,
      profile: SAMPLE_PROFILE,
      walletBalance: 100,
      paymentMethods: methodsWithAndWithoutQr,
      paymentMethodsLoading: false,
      initialStep: 3,
      initialPaymentMethod: 'qr-with-image',
      initialSenderSubmitted: true,
      onBackToCart: () => {},
      onBackToStore: () => {},
      onGoToOrders: () => {},
      onGoToWallet: () => {},
      onRequestSignIn: () => {},
      onOrdersPlaced: () => {},
    })
  );

  assert.match(qrStage2Html, /src="https:\/\/res\.cloudinary\.com\/demo\/image\/upload\/store-qr\.png"/);
  assert.match(qrStage2Html, /alt="Bangla QR Verified QR code"/);
  assert.doesNotMatch(qrStage2Html, /lucide-qr-code/);
  assert.doesNotMatch(qrStage2Html, /Unconfigured QR/);
});


