import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  LogIn,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingCart,
  Tag,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { submitCartCheckout } from '../services/storeService';
import type {
  CartItem,
  CartState,
  CouponRecord,
  CouponUsageRecord,
  FeedItem,
  GeneralSettings,
  MfsChannel,
  OrderRecord,
  PaymentMethodId,
  TopupProduct,
} from '../types/store';
import { formatCheckoutInstructions } from '../utils/adminLogic';
import {
  calculateCartTotals,
  DEFAULT_COUPONS,
  isSensitiveOrderDetailKey,
  MAX_ITEM_QUANTITY,
  normalizeCouponCode,
  REDACTED_CART_PLACEHOLDER,
  validateCouponForSubtotal,
} from '../utils/cartLogic';
import { validateDynamicCoupon } from '../utils/couponLogic';
import {
  formatBdt,
  validateMinOrderAmount,
  validatePayment,
} from '../utils/orderLogic';
import { ProductArtwork } from './ProductArtwork';

interface CartViewProps {
  cart: CartState;
  user: User | null;
  walletBalance: number;
  mfsChannels?: MfsChannel[];
  generalSettings?: GeneralSettings;
  coupons?: CouponRecord[];
  couponsLoading?: boolean;
  userUsages?: CouponUsageRecord[];
  isBanned?: boolean;
  onUpdateQuantity: (itemId: string, nextQuantity: number) => void;
  onRemoveItem: (itemId: string) => void;
  onClearCart: () => void;
  onApplyCoupon: (code: string) => void;
  onRemoveCoupon: () => void;
  onBackToStore: () => void;
  onGoToOrders: () => void;
  onGoToWallet: () => void;
  onProceedToCheckout?: () => void;
  onRequestSignIn: (notice?: string) => void;
  onOrdersPlaced: (
    orders: OrderRecord[],
    feedItems: FeedItem[],
    newWalletBalance?: number
  ) => void;
  onError?: (message: string) => void;
}

function buildThumbnailProduct(item: CartItem): TopupProduct {
  return {
    id: item.productId,
    slug: item.productId,
    title: item.productTitle,
    subtitle: item.packageLabel,
    category: 'games',
    categoryLabel: item.categoryLabel,
    deliverySpeed: item.deliverySpeed,
    inputKind: 'uid',
    inputLabel: 'Player ID',
    inputPlaceholder: '',
    imageUrl: item.imageUrl,
    accentFrom: item.accentFrom || '#4f46e5',
    accentTo: item.accentTo || '#7c3aed',
    iconKey: item.iconKey || 'gamepad',
    instructions: [],
    packages: [
      {
        id: item.packageId,
        label: item.packageLabel,
        priceBdt: item.unitPriceBdt,
      },
    ],
  };
}

export function CartView({
  cart,
  user,
  walletBalance,
  mfsChannels,
  generalSettings,
  coupons,
  couponsLoading = false,
  userUsages = [],
  isBanned = false,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
  onApplyCoupon,
  onRemoveCoupon,
  onBackToStore,
  onGoToOrders,
  onGoToWallet,
  onProceedToCheckout,
  onRequestSignIn,
  onOrdersPlaced,
  onError,
}: CartViewProps) {
  const [couponInput, setCouponInput] = useState<string>(cart.couponCode || '');
  const [couponFeedback, setCouponFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState<boolean>(false);

  const activeChannels = (mfsChannels ?? []).filter(
    (c) => c.isActive !== false
  );
  const minOrderBdt = Math.max(1, generalSettings?.minOrderAmountBdt ?? 1);

  const [customerName, setCustomerName] = useState<string>(
    user?.displayName || ''
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>(
    user ? 'wallet' : (activeChannels[0]?.id ?? 'wallet')
  );
  const [senderNumber, setSenderNumber] = useState<string>('');
  const [trxId, setTrxId] = useState<string>('');
  const [copiedMethod, setCopiedMethod] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [confirmedOrders, setConfirmedOrders] = useState<OrderRecord[] | null>(
    null
  );

  useEffect(() => {
    setCouponInput(cart.couponCode || '');
  }, [cart.couponCode]);

  useEffect(() => {
    if (user?.displayName && !customerName.trim()) {
      setCustomerName(user.displayName);
    }
  }, [user?.displayName, customerName]);

  useEffect(() => {
    if (!user && paymentMethod === 'wallet' && activeChannels[0]?.id) {
      setPaymentMethod(activeChannels[0].id);
    }
  }, [user, paymentMethod, activeChannels]);

  const usesDynamicCoupons = coupons !== undefined;
  const totals = usesDynamicCoupons
    ? calculateCartTotals(cart.items, cart.couponCode, {
        dynamicCoupons: coupons,
        userUsages,
        userId: user?.uid,
      })
    : calculateCartTotals(cart.items, cart.couponCode);
  const activeChannel = activeChannels.find((c) => c.id === paymentMethod);

  useEffect(() => {
    if (!usesDynamicCoupons || couponsLoading || !cart.couponCode) return;
    const recheck = validateDynamicCoupon({
      code: cart.couponCode,
      coupons: coupons ?? [],
      subtotalBdt: totals.subtotalBdt,
      userUsages,
      userId: user?.uid,
    });
    if (!recheck.valid) {
      onRemoveCoupon();
      setCouponFeedback({
        type: 'error',
        message: recheck.error ?? 'Invalid coupon',
      });
    }
  }, [
    usesDynamicCoupons,
    couponsLoading,
    cart.couponCode,
    coupons,
    totals.subtotalBdt,
    userUsages,
    user?.uid,
    onRemoveCoupon,
  ]);

  const handleCouponApply = (e?: React.FormEvent, overrideCode?: string) => {
    if (e) e.preventDefault();
    const candidate = normalizeCouponCode(overrideCode ?? couponInput);

    if (usesDynamicCoupons) {
      const result = validateDynamicCoupon({
        code: candidate,
        coupons: coupons ?? [],
        subtotalBdt: totals.subtotalBdt,
        userUsages,
        userId: user?.uid,
      });
      if (!result.valid || !result.coupon) {
        setCouponFeedback({
          type: 'error',
          message: result.error ?? 'Invalid coupon',
        });
        return;
      }
      setCouponInput(result.coupon.code);
      onApplyCoupon(result.coupon.code);
      setCouponFeedback({
        type: 'success',
        message: `${result.coupon.code} applied — saving ${formatBdt(result.discountBdt)}!`,
      });
      return;
    }

    const result = validateCouponForSubtotal(candidate, totals.subtotalBdt);
    if (!result.valid || !result.coupon) {
      setCouponFeedback({
        type: 'error',
        message: result.error ?? 'Invalid promo code.',
      });
      return;
    }
    setCouponInput(result.coupon.code);
    onApplyCoupon(result.coupon.code);
    setCouponFeedback({
      type: 'success',
      message: `${result.coupon.code} applied — saving ${formatBdt(result.discountBdt)}!`,
    });
  };

  const handleCouponRemove = () => {
    setCouponInput('');
    setCouponFeedback(null);
    onRemoveCoupon();
  };

  const handleCopyNumber = async (num: string, id: string) => {
    try {
      await navigator.clipboard.writeText(num.replace(/-/g, ''));
      setCopiedMethod(id);
      window.setTimeout(() => setCopiedMethod(null), 1800);
    } catch {
      setCopiedMethod(id);
    }
  };

  const handleProceedClick = () => {
    setCheckoutError(null);
    if (cart.items.length === 0) return;

    if (!user) {
      setCheckoutError('Please sign in to proceed to checkout.');
      onRequestSignIn('Please sign in to proceed to checkout.');
      return;
    }

    if (isBanned) {
      setCheckoutError(
        'Your account is suspended from placing new orders. Contact Support for review.'
      );
      return;
    }

    const minOrderCheck = validateMinOrderAmount(totals.totalBdt, minOrderBdt);
    if (!minOrderCheck.valid) {
      setCheckoutError(minOrderCheck.error ?? 'Minimum order limit not met.');
      return;
    }

    if (onProceedToCheckout) {
      onProceedToCheckout();
      return;
    }

    setCheckoutOpen(true);
  };

  const handleConfirmCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);

    if (!user) {
      setCheckoutError('Please login to place an order.');
      onRequestSignIn('Please sign in to proceed to checkout.');
      return;
    }

    if (isBanned) {
      setCheckoutError(
        'Your account is suspended from placing new orders. Contact Support for review.'
      );
      return;
    }

    if (cart.items.length === 0) {
      setCheckoutError('Your cart is empty.');
      return;
    }

    const minOrderCheck = validateMinOrderAmount(totals.totalBdt, minOrderBdt);
    if (!minOrderCheck.valid) {
      setCheckoutError(
        minOrderCheck.error ?? 'Order amount is below minimum limit.'
      );
      return;
    }

    const payCheck = validatePayment(
      paymentMethod,
      totals.totalBdt,
      walletBalance,
      senderNumber,
      trxId
    );
    if (!payCheck.valid) {
      setCheckoutError(payCheck.error ?? 'Check your payment details.');
      return;
    }

    setSubmitting(true);
    try {
      const displayCustomer =
        customerName.trim() || user.displayName || 'Customer';
      const result = await submitCartCheckout({
        user,
        items: cart.items,
        couponCode: totals.appliedCoupon?.code ?? '',
        totalDiscountBdt: totals.discountBdt,
        customerName: displayCustomer,
        paymentMethod,
        senderNumber,
        trxId,
      });

      setConfirmedOrders(result.orders);
      setCheckoutOpen(false);
      setCouponFeedback(null);
      setSenderNumber('');
      setTrxId('');
      onOrdersPlaced(result.orders, result.feedItems, result.newWalletBalance);
    } catch (err) {
      const msg =
        err instanceof Error && err.message.trim()
          ? err.message
          : generalSettings?.orderErrorMessage ||
            'Unable to complete cart checkout right now.';
      setCheckoutError(msg);
      onError?.(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedOrders && confirmedOrders.length > 0) {
    const totalReceiptPaid = confirmedOrders.reduce(
      (sum, ord) => sum + ord.amountBdt,
      0
    );
    return (
      <section
        aria-label="Cart order confirmation"
        className="max-w-2xl mx-auto py-4 text-slate-100"
      >
        <div className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="flex items-center gap-3 text-emerald-400">
            <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                Checkout Complete
              </p>
              <h1 className="font-display text-2xl font-bold text-white">
                {confirmedOrders.length}{' '}
                {confirmedOrders.length === 1 ? 'Order' : 'Orders'} Placed
              </h1>
            </div>
          </div>

          <p className="text-sm text-slate-300">
            All items from your cart have been submitted with status{' '}
            <strong className="text-amber-300">Pending</strong> and are queued
            for verification and top-up delivery.
          </p>

          <div className="divide-y divide-slate-800 border-t border-b border-[var(--card-border-dark)]">
            {confirmedOrders.map((ord) => (
              <div
                key={ord.id}
                className="py-3.5 flex items-center justify-between gap-4 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-mono-tabular text-xs font-semibold text-[var(--primary-accent-light)]">
                    #{ord.orderNumber}
                  </p>
                  <p className="font-semibold text-white truncate">
                    {ord.productTitle} — {ord.packageLabel}
                  </p>
                  <p className="text-xs text-slate-400 font-mono-tabular truncate">
                    Target: {ord.playerUid}
                    {ord.zoneId ? ` (${ord.zoneId})` : ''}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-mono-tabular font-bold text-white">
                    {formatBdt(ord.amountBdt)}
                  </p>
                  <p className="text-[11px] font-semibold text-amber-300">
                    {ord.status}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-baseline justify-between text-sm">
            <span className="text-slate-400">Total Payable Recorded</span>
            <span className="font-mono-tabular text-xl font-bold text-white">
              {formatBdt(totalReceiptPaid)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onGoToOrders}
              className="px-5 py-2.5 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
            >
              View My Orders
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmedOrders(null);
                onBackToStore();
              }}
              className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold rounded-xl transition-colors cursor-pointer"
            >
              Continue Shopping
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Shopping cart"
      data-testid="cart-page"
      className="space-y-6 text-slate-100"
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--card-border-dark)] pb-4">
        <div className="space-y-1">
          <button
            type="button"
            onClick={onBackToStore}
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-400 hover:text-[var(--primary-accent-light)] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to Storefront</span>
          </button>
          <div className="flex items-baseline gap-3">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
              Your Cart
            </h1>
            <span className="font-mono-tabular text-xs sm:text-sm font-medium text-slate-400">
              {totals.itemCount} {totals.itemCount === 1 ? 'item' : 'items'}
            </span>
          </div>
        </div>

        {cart.items.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setCheckoutOpen(false);
              setCouponFeedback(null);
              onClearCart();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-300 hover:text-rose-300 bg-[var(--card-bg-dark)] hover:bg-slate-800 border border-[var(--card-border-dark)] rounded-lg transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Clear Cart</span>
          </button>
        )}
      </div>

      {cart.items.length === 0 ? (
        <div className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-10 sm:p-14 text-center max-w-2xl mx-auto">
          <div className="w-14 h-14 rounded-2xl bg-slate-800/80 border border-slate-700 text-[var(--primary-accent-light)] flex items-center justify-center mx-auto">
            <ShoppingCart className="w-7 h-7" aria-hidden="true" />
          </div>
          <h2 className="mt-4 font-display text-xl font-bold text-white">
            Your cart is empty
          </h2>
          <p className="mt-1.5 text-sm text-slate-400 max-w-md mx-auto">
            Pick a game top-up, diamond pack, or subscription and click Add to
            Cart or Buy Now to build your order.
          </p>
          <button
            type="button"
            onClick={onBackToStore}
            className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-color)]"
          >
            <span>Browse Games &amp; Top-Ups</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Product List */}
          <div className="lg:col-span-8 space-y-4">
            <div className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl overflow-hidden divide-y divide-slate-800">
              {cart.items.map((item) => {
                const lineTotal = item.unitPriceBdt * item.quantity;
                const thumbProduct = buildThumbnailProduct(item);
                const detailEntries = item.orderDetails
                  ? Object.entries(item.orderDetails).filter(([, v]) => Boolean(v))
                  : [];

                return (
                  <article
                    key={item.id}
                    aria-label={item.productTitle}
                    className="p-4 sm:p-5 flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between"
                  >
                    <div className="flex items-start gap-4 min-w-0 flex-1">
                      <ProductArtwork
                        product={thumbProduct}
                        className="w-20 h-20 rounded-xl shrink-0 border border-[var(--card-border-dark)]"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          {item.categoryLabel} · {item.deliverySpeed}
                        </p>
                        <h2 className="font-display text-base sm:text-lg font-bold text-white leading-snug">
                          {item.productTitle}
                        </h2>
                        <p className="text-sm font-medium text-[var(--primary-accent-light)]">
                          {item.packageLabel}
                        </p>
                        <p className="text-xs text-slate-400 font-mono-tabular break-all">
                          Account: <span className="text-slate-200">{item.playerUid}</span>
                          {item.zoneId ? ` · Zone ${item.zoneId}` : ''}
                        </p>
                        {detailEntries.length > 0 && (
                          <p className="text-[11px] text-slate-400 truncate">
                            {detailEntries
                              .map(([k, v]) => {
                                if (v === REDACTED_CART_PLACEHOLDER) {
                                  return `${k}: Re-enter at checkout`;
                                }
                                if (isSensitiveOrderDetailKey(k)) {
                                  return `${k}: ••••••••`;
                                }
                                return `${k}: ${v}`;
                              })
                              .join(' · ')}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="w-full sm:w-auto flex sm:flex-col items-center sm:items-end justify-between gap-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-800/80 shrink-0">
                      <div className="text-left sm:text-right">
                        <p className="font-mono-tabular text-base sm:text-lg font-bold text-white">
                          {formatBdt(lineTotal)}
                        </p>
                        <p className="font-mono-tabular text-[11px] text-slate-400">
                          {formatBdt(item.unitPriceBdt)} each
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="inline-flex items-center bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] rounded-lg">
                          <button
                            type="button"
                            aria-label={`Decrease quantity for ${item.productTitle} ${item.packageLabel}`}
                            disabled={item.quantity <= 1}
                            onClick={() =>
                              onUpdateQuantity(item.id, item.quantity - 1)
                            }
                            className="p-2 text-slate-300 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <span
                            data-testid={`cart-qty-${item.id}`}
                            className="px-3 text-sm font-semibold font-mono-tabular text-white"
                          >
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            aria-label={`Increase quantity for ${item.productTitle} ${item.packageLabel}`}
                            disabled={item.quantity >= MAX_ITEM_QUANTITY}
                            onClick={() =>
                              onUpdateQuantity(item.id, item.quantity + 1)
                            }
                            className="p-2 text-slate-300 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>

                        <button
                          type="button"
                          aria-label={`Remove ${item.productTitle} ${item.packageLabel} from cart`}
                          onClick={() => onRemoveItem(item.id)}
                          className="p-2 rounded-lg bg-[var(--page-bg-dark)] hover:bg-rose-950/70 border border-[var(--card-border-dark)] hover:border-rose-700/60 text-slate-400 hover:text-rose-300 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {!user && (
              <div className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs sm:text-sm text-slate-300">
                  Your cart items are saved in this browser and will sync
                  automatically when you sign in to your account.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    onRequestSignIn('Sign in to sync your cart and checkout.')
                  }
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sign In</span>
                </button>
              </div>
            )}
          </div>

          {/* Right Column: Coupon, Totals & Checkout */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24 space-y-4">
            {/* Coupon Box */}
            <div className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="cart-coupon-input"
                  className="inline-flex items-center gap-2 text-sm font-bold text-white"
                >
                  <Tag className="w-4 h-4 text-[var(--primary-accent-light)]" aria-hidden="true" />
                  <span>Promo Coupon</span>
                </label>
                {totals.appliedCoupon && (
                  <button
                    type="button"
                    data-testid="cart-remove-coupon"
                    onClick={handleCouponRemove}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-rose-400 hover:text-rose-300 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Remove coupon</span>
                  </button>
                )}
              </div>

              <form onSubmit={handleCouponApply} className="flex gap-2">
                <input
                  id="cart-coupon-input"
                  data-testid="cart-coupon-input"
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Coupon code (e.g. WELCOME10)"
                  className="flex-1 min-w-0 px-3.5 py-2.5 text-sm font-mono-tabular uppercase bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] focus:border-[var(--primary-color)]"
                />
                <button
                  type="submit"
                  data-testid="cart-apply-coupon"
                  className="px-4 py-2.5 bg-slate-800 hover:bg-[var(--primary-hover)] border border-slate-700 hover:border-[var(--primary-color)] text-white text-xs sm:text-sm font-semibold rounded-xl transition-colors shrink-0 cursor-pointer"
                >
                  Apply coupon
                </button>
              </form>

              {!usesDynamicCoupons && (
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Available codes:{' '}
                  {DEFAULT_COUPONS.map((c, idx) => (
                    <span key={c.code}>
                      <button
                        type="button"
                        onClick={() => handleCouponApply(undefined, c.code)}
                        className="font-mono-tabular font-semibold text-[var(--primary-accent-light)] hover:text-[var(--primary-accent-light)] underline-offset-2 hover:underline cursor-pointer"
                      >
                        {c.code}
                      </button>
                      {idx < DEFAULT_COUPONS.length - 1 ? ', ' : ''}
                    </span>
                  ))}
                </p>
              )}

              {(couponFeedback || totals.couponError) && (
                <div
                  data-testid="cart-coupon-feedback"
                  role={
                    couponFeedback?.type === 'error' || totals.couponError
                      ? 'alert'
                      : 'status'
                  }
                  className={`p-2.5 rounded-lg text-xs font-medium border ${
                    couponFeedback?.type === 'error' || totals.couponError
                      ? 'bg-rose-950/60 border-rose-800/80 text-rose-300'
                      : 'bg-emerald-950/60 border-emerald-800/80 text-emerald-300'
                  }`}
                >
                  {totals.couponError || couponFeedback?.message}
                </div>
              )}
            </div>

            {/* Totals & Proceed CTA */}
            <div className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-5 space-y-4">
              <h2 className="font-display text-lg font-bold text-white">
                Order Summary
              </h2>

              <dl className="space-y-2.5 text-sm border-b border-[var(--card-border-dark)] pb-4">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-400">
                    Subtotal ({totals.itemCount}{' '}
                    {totals.itemCount === 1 ? 'item' : 'items'})
                  </dt>
                  <dd
                    data-testid="cart-subtotal"
                    className="font-mono-tabular font-semibold text-slate-100"
                  >
                    {formatBdt(totals.subtotalBdt)}
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-400">
                    Discount
                    {totals.appliedCoupon
                      ? ` (${totals.appliedCoupon.code})`
                      : ''}
                  </dt>
                  <dd
                    data-testid="cart-discount"
                    className={`font-mono-tabular font-semibold ${
                      totals.discountBdt > 0
                        ? 'text-emerald-400'
                        : 'text-slate-400'
                    }`}
                  >
                    {totals.discountBdt > 0
                      ? `-${formatBdt(totals.discountBdt)}`
                      : formatBdt(0)}
                  </dd>
                </div>
              </dl>

              <div className="flex items-baseline justify-between">
                <span className="text-sm font-medium text-slate-300">
                  Total
                </span>
                <span
                  data-testid="cart-total"
                  className="font-mono-tabular text-2xl font-bold text-white"
                >
                  {formatBdt(totals.totalBdt)}
                </span>
              </div>

              {checkoutError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-950/70 border border-rose-800 text-xs font-medium text-rose-200"
                >
                  {checkoutError}
                </div>
              )}

              {!checkoutOpen ? (
                <button
                  type="button"
                  onClick={handleProceedClick}
                  disabled={isBanned}
                  data-testid="cart-proceed-checkout"
                  className="w-full py-3 px-4 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-color)]"
                >
                  <span>Proceed to checkout</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              ) : (
                <form
                  onSubmit={handleConfirmCheckout}
                  className="space-y-4 pt-3 border-t border-[var(--card-border-dark)]"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-white">
                      Payment Details
                    </h3>
                    <button
                      type="button"
                      onClick={() => setCheckoutOpen(false)}
                      className="text-xs font-medium text-slate-400 hover:text-slate-200 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>

                  <div>
                    <label
                      htmlFor="cart-customer-name"
                      className="block text-xs font-medium text-slate-300 mb-1"
                    >
                      Your Name (for receipt)
                    </label>
                    <input
                      id="cart-customer-name"
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Enter your name"
                      className="w-full px-3 py-2 text-sm bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-300">
                        Select Payment Method
                      </span>
                      <button
                        type="button"
                        onClick={onGoToWallet}
                        className="text-[11px] font-semibold text-[var(--primary-accent-light)] hover:text-[var(--primary-accent-light)] cursor-pointer"
                      >
                        Add Wallet Money
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {user && (
                        <button
                          type="button"
                          aria-pressed={paymentMethod === 'wallet'}
                          onClick={() => setPaymentMethod('wallet')}
                          className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                            paymentMethod === 'wallet'
                              ? 'border-[var(--primary-border)] bg-[var(--primary-color)]/20 text-white'
                              : 'border-[var(--card-border-dark)] bg-[var(--page-bg-dark)] text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 text-xs font-semibold">
                            <Wallet
                              className="w-3.5 h-3.5 text-[var(--primary-accent-light)]"
                              aria-hidden="true"
                            />
                            <span>Wallet</span>
                          </div>
                          <p className="mt-1 font-mono-tabular text-xs font-bold text-[var(--primary-accent-light)]">
                            {formatBdt(walletBalance)}
                          </p>
                        </button>
                      )}

                      {activeChannels.map((ch) => {
                        const selected = paymentMethod === ch.id;
                        return (
                          <button
                            key={ch.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => setPaymentMethod(ch.id)}
                            className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                              selected
                                ? 'border-[var(--primary-border)] bg-[var(--primary-color)]/20 text-white'
                                : 'border-[var(--card-border-dark)] bg-[var(--page-bg-dark)] text-slate-300 hover:border-slate-700'
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className={`w-5 h-5 rounded ${ch.colorClass} text-white text-[10px] font-bold inline-flex items-center justify-center shrink-0`}
                                aria-hidden="true"
                              >
                                {ch.badgeText}
                              </span>
                              <span className="text-xs font-semibold">
                                {ch.name}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    {activeChannels.length === 0 && (
                      <p className="text-[11px] text-slate-400">
                        Manual MFS payment channels are unavailable right now. Use Wallet or proceed to full checkout.
                      </p>
                    )}
                  </div>

                  {activeChannel && (
                    <div className="p-3.5 rounded-xl bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] space-y-3">
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        {formatCheckoutInstructions(
                          generalSettings?.checkoutInstructions,
                          {
                            amount: formatBdt(totals.totalBdt),
                            method: activeChannel.name,
                            number: activeChannel.merchantNumber,
                          }
                        )}
                      </p>

                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-[11px] text-slate-400">
                            Send{' '}
                            <strong className="text-white">
                              {formatBdt(totals.totalBdt)}
                            </strong>{' '}
                            to {activeChannel.name}
                          </p>
                          <p className="font-mono-tabular text-sm font-bold text-white">
                            {activeChannel.merchantNumber}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyNumber(
                              activeChannel.merchantNumber,
                              activeChannel.id
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 rounded-lg cursor-pointer"
                        >
                          {copiedMethod === activeChannel.id ? (
                            <>
                              <Check
                                className="w-3.5 h-3.5 text-emerald-400"
                                aria-hidden="true"
                              />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy
                                className="w-3.5 h-3.5"
                                aria-hidden="true"
                              />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>

                      <div className="space-y-2.5">
                        <div>
                          <label
                            htmlFor="cart-sender-number"
                            className="block text-xs font-medium text-slate-300 mb-1"
                          >
                            Sender {activeChannel.name} Number
                          </label>
                          <input
                            id="cart-sender-number"
                            type="tel"
                            value={senderNumber}
                            onChange={(e) => setSenderNumber(e.target.value)}
                            placeholder="017XXXXXXXX"
                            className="w-full px-3 py-2 text-sm font-mono-tabular bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="cart-trx-id"
                            className="block text-xs font-medium text-slate-300 mb-1"
                          >
                            Transaction ID (TrxID)
                          </label>
                          <input
                            id="cart-trx-id"
                            type="text"
                            value={trxId}
                            onChange={(e) => setTrxId(e.target.value)}
                            placeholder="e.g. BL9K281X"
                            className="w-full px-3 py-2 text-sm font-mono-tabular bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting || isBanned}
                    className="w-full py-3 px-4 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
                  >
                    {submitting
                      ? 'Submitting Order...'
                      : `Place Order (${formatBdt(totals.totalBdt)})`}
                  </button>
                </form>
              )}

              <p className="flex items-center justify-center gap-1.5 text-xs text-slate-400">
                <ShieldCheck
                  className="w-4 h-4 text-emerald-400"
                  aria-hidden="true"
                />
                <span>Automated 24/7 verified delivery</span>
              </p>
            </div>
          </aside>
        </div>
      )}
    </section>
  );
}
