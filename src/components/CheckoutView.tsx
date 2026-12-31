import { logError } from '../utils/logError';
import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Clock,
  Copy,
  CreditCard,
  HelpCircle,
  Info,
  Loader2,
  LogIn,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Tag,
  User as UserIcon,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  submitCartCheckout,
  updateUserProfileDetails,
} from '../services/storeService';
import type {
  AutomatedGatewaySettings,
  CartItem,
  CartState,
  CouponRecord,
  CouponUsageRecord,
  FeedItem,
  GeneralSettings,
  MfsChannel,
  OrderRecord,
  PaymentMethodConfig,
  PaymentMethodId,
  SupportSettings,
  TopupProduct,
  UserProfile,
} from '../types/store';
import {
  calculateCartTotals,
  normalizeCouponCode,
  REDACTED_CART_PLACEHOLDER,
} from '../utils/cartLogic';
import { validateDynamicCoupon } from '../utils/couponLogic';
import {
  buildDynamicPaymentOptions,
  buildInitialBillingDetails,
  CHECKOUT_STEPS,
  extractCartItemOrderDisplay,
  formatCountdownMmSs,
  formatDefaultSendMoneyInstruction,
  interpolateGatewayInstructions,
  mergePrefilledBillingDetails,
  PAYMENT_FILTER_TABS,
  resolveGatewayQrImageUrl,
  resolveWalletGatewayConfig,
  validateBillingDetails,
  validateSenderSubmission,
  validateStep2OrderReview,
  validateTrxIdSubmission,
  type BillingDetails,
  type BillingFieldKey,
  type CheckoutStepNumber,
  type PaymentFilterTabId,
} from '../utils/checkoutLogic';
import {
  formatBdt,
  validateMinOrderAmount,
  validatePayment,
} from '../utils/orderLogic';
import {
  AUTOMATED_GATEWAY_DESCRIPTION,
  AUTOMATED_GATEWAY_DISPLAY_NAME,
  isEmonPayFlagEnabled,
} from '../utils/emonpayDeposit';
import { OrderSuccessView } from './OrderSuccessView';
import { ProductArtwork } from './ProductArtwork';
import { SkeletonPaymentGrid } from './Skeletons';

const PAYMENT_COUNTDOWN_SECONDS = 60 * 60;

type GatewayCategoryFilter = PaymentFilterTabId;

interface CheckoutViewProps {
  cart: CartState;
  user: User | null;
  profile: UserProfile;
  walletBalance: number;
  mfsChannels?: MfsChannel[];
  paymentMethods?: PaymentMethodConfig[];
  paymentMethodsLoading?: boolean;
  paymentMethodsError?: string | null;
  onRetryPaymentMethods?: () => void;
  coupons?: CouponRecord[];
  couponsLoading?: boolean;
  userUsages?: CouponUsageRecord[];
  automatedGateways?: AutomatedGatewaySettings;
  generalSettings?: GeneralSettings;
  supportSettings?: SupportSettings;
  brandLogoUrl?: string;
  isBanned?: boolean;
  initialStep?: CheckoutStepNumber;
  initialBilling?: BillingDetails | null;
  initialPaymentMethod?: PaymentMethodId | '';
  initialSenderSubmitted?: boolean;
  onApplyCoupon?: (code: string) => void;
  onRemoveCoupon?: () => void;
  onGoToPayment?: (billing: BillingDetails) => void;
  onStepChange?: (step: CheckoutStepNumber) => void;
  onBackToCart: () => void;
  onBackToStore: () => void;
  onGoToOrders: () => void;
  onGoToWallet: () => void;
  onGoToSupport?: () => void;
  onRequestSignIn: (notice?: string) => void;
  onProfileUpdated?: (next: UserProfile) => void;
  onOrdersPlaced: (
    orders: OrderRecord[],
    feedItems: FeedItem[],
    newWalletBalance?: number,
    billing?: BillingDetails
  ) => void;
  onError?: (message: string) => void;
  onToast?: (type: 'success' | 'error', message: string) => void;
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

export function CheckoutView({
  cart,
  user,
  profile,
  walletBalance,
  mfsChannels,
  paymentMethods,
  paymentMethodsLoading = false,
  paymentMethodsError = null,
  onRetryPaymentMethods,
  coupons,
  couponsLoading = false,
  userUsages = [],
  automatedGateways,
  generalSettings,
  supportSettings,
  brandLogoUrl,
  isBanned = false,
  initialStep = 1,
  initialBilling = null,
  initialPaymentMethod = '',
  initialSenderSubmitted = false,
  onApplyCoupon,
  onRemoveCoupon,
  onGoToPayment,
  onStepChange,
  onBackToCart,
  onBackToStore,
  onGoToOrders,
  onGoToWallet,
  onGoToSupport,
  onRequestSignIn,
  onProfileUpdated,
  onOrdersPlaced,
  onError,
  onToast,
}: CheckoutViewProps) {
  const [step, setStep] = useState<CheckoutStepNumber>(initialStep);
  const [billing, setBilling] = useState<BillingDetails>(() =>
    initialBilling && (initialBilling.name || initialBilling.phone || initialBilling.address)
      ? initialBilling
      : buildInitialBillingDetails(user, profile)
  );
  const [touchedFields, setTouchedFields] = useState<
    Partial<Record<BillingFieldKey, boolean>>
  >({});
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<BillingFieldKey, string>>
  >({});
  const [billingBannerError, setBillingBannerError] = useState<string | null>(
    null
  );

  const usesDynamicCoupons = coupons !== undefined;
  const totals = usesDynamicCoupons
    ? calculateCartTotals(cart.items, cart.couponCode, {
        dynamicCoupons: coupons,
        userUsages,
        userId: user?.uid,
      })
    : calculateCartTotals(cart.items, cart.couponCode);
  const isWalletInsufficient = walletBalance < totals.totalBdt;

  const [step2CouponOpen, setStep2CouponOpen] = useState<boolean>(false);
  const [step2CouponInput, setStep2CouponInput] = useState<string>(
    cart.couponCode || ''
  );
  const [step2CouponFeedback, setStep2CouponFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  // In-memory only re-entry values for password fields redacted on page reload
  const [reenteredSecrets, setReenteredSecrets] = useState<
    Record<string, Record<string, string>>
  >({});

  const redactedSecretFields = useMemo(() => {
    const missing: Array<{ itemId: string; productTitle: string; label: string }> = [];
    for (const item of cart.items) {
      if (!item.orderDetails) continue;
      for (const [label, val] of Object.entries(item.orderDetails)) {
        if (String(val ?? '').trim() === REDACTED_CART_PLACEHOLDER) {
          missing.push({ itemId: item.id, productTitle: item.productTitle, label });
        }
      }
    }
    return missing;
  }, [cart.items]);

  const missingReenteredSecrets = useMemo(
    () =>
      redactedSecretFields.filter(
        (f) => !String(reenteredSecrets[f.itemId]?.[f.label] ?? '').trim()
      ),
    [redactedSecretFields, reenteredSecrets]
  );

  const itemsWithInMemorySecrets = useMemo(
    () =>
      cart.items.map((item) => {
        const overrides = reenteredSecrets[item.id];
        if (!item.orderDetails || !overrides) return item;
        const merged: Record<string, string> = { ...item.orderDetails };
        for (const [label, val] of Object.entries(overrides)) {
          if (merged[label] === REDACTED_CART_PLACEHOLDER && val.trim()) {
            merged[label] = val;
          }
        }
        return { ...item, orderDetails: merged };
      }),
    [cart.items, reenteredSecrets]
  );

  const dynamicGateways = useMemo(() => {
    const base = buildDynamicPaymentOptions(paymentMethods);
    if (paymentMethods && paymentMethods.length > 0) {
      return base;
    }
    if (!mfsChannels || mfsChannels.length === 0) {
      return base;
    }
    const channelMap = new Map(mfsChannels.map((c) => [c.id, c]));
    return base.map((gw) => {
      const legacyMatch = channelMap.get(gw.id as MfsChannel['id']);
      if (!legacyMatch || legacyMatch.isActive === false) return gw;
      return {
        ...gw,
        number: legacyMatch.merchantNumber?.trim() || gw.number,
        accountName: legacyMatch.accountType?.trim() || gw.accountName,
      };
    });
  }, [paymentMethods, mfsChannels]);

  const walletGateway = useMemo(
    () => resolveWalletGatewayConfig(paymentMethods),
    [paymentMethods]
  );

  const emonpayActive = isEmonPayFlagEnabled(automatedGateways?.emonpayEnabled);

  const minOrderBdt = Math.max(1, generalSettings?.minOrderAmountBdt ?? 1);

  const [gatewayFilter, setGatewayFilter] =
    useState<GatewayCategoryFilter>('all');
  const [brandLogoFailed, setBrandLogoFailed] = useState(false);

  useEffect(() => {
    setBrandLogoFailed(false);
  }, [brandLogoUrl]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId | ''>(
    initialPaymentMethod
  );
  const [agreedToTerms, setAgreedToTerms] = useState<boolean>(
    initialStep === 3
  );
  const [senderNumber, setSenderNumber] = useState<string>('');
  const [senderSubmitted, setSenderSubmitted] = useState<boolean>(
    Boolean(initialSenderSubmitted && initialPaymentMethod && initialPaymentMethod !== 'wallet')
  );
  const [trxId, setTrxId] = useState<string>('');
  const [trxSubmitted, setTrxSubmitted] = useState<boolean>(false);
  const [senderTouched, setSenderTouched] = useState<boolean>(false);
  const [trxTouched, setTrxTouched] = useState<boolean>(false);
  const [copiedKey, setCopiedKey] = useState<'number' | 'amount' | null>(null);
  const [failedLogos, setFailedLogos] = useState<Record<string, boolean>>({});
  const [countdownSeconds, setCountdownSeconds] = useState<number>(
    PAYMENT_COUNTDOWN_SECONDS
  );
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [confirmedOrders, setConfirmedOrders] = useState<OrderRecord[] | null>(
    null
  );
  const [confirmedBilling, setConfirmedBilling] =
    useState<BillingDetails | null>(null);

  useEffect(() => {
    const prefill = buildInitialBillingDetails(user, profile);
    setBilling((prev) =>
      mergePrefilledBillingDetails(prev, touchedFields, prefill)
    );
  }, [
    user?.uid,
    user?.displayName,
    user?.email,
    user?.phoneNumber,
    profile.displayName,
    profile.email,
    profile.phone,
    profile.address,
    touchedFields,
  ]);

  useEffect(() => {
    setStep(initialStep);
  }, [initialStep]);

  useEffect(() => {
    if (
      initialBilling &&
      (initialBilling.name ||
        initialBilling.email ||
        initialBilling.phone ||
        initialBilling.address)
    ) {
      setBilling(initialBilling);
    }
  }, [initialBilling]);

  useEffect(() => {
    if (!paymentMethod) return;
    if (paymentMethod === 'emonpay') {
      if (!emonpayActive) {
        setPaymentMethod('');
      }
      return;
    }
    if ((!user || isWalletInsufficient || !walletGateway.active) && paymentMethod === 'wallet') {
      setPaymentMethod('');
      return;
    }
    if (
      paymentMethod !== 'wallet' &&
      dynamicGateways.length > 0 &&
      !dynamicGateways.some((gw) => gw.id === paymentMethod)
    ) {
      setPaymentMethod('');
    }
  }, [user, isWalletInsufficient, walletGateway.active, emonpayActive, paymentMethod, dynamicGateways]);

  useEffect(() => {
    if (step !== 3) return;
    setCountdownSeconds(PAYMENT_COUNTDOWN_SECONDS);
    const timer = window.setInterval(() => {
      setCountdownSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [step]);

  useEffect(() => {
    setStep2CouponInput(cart.couponCode || '');
  }, [cart.couponCode]);

  // Re-validate applied coupon when entering Step 2 / Step 3 or when coupons update
  useEffect(() => {
    if (!usesDynamicCoupons || couponsLoading || !cart.couponCode) return;
    const check = validateDynamicCoupon({
      code: cart.couponCode,
      coupons: coupons ?? [],
      subtotalBdt: totals.subtotalBdt,
      userUsages,
      userId: user?.uid,
    });
    if (!check.valid) {
      onRemoveCoupon?.();
      setStep2CouponFeedback({
        type: 'error',
        message: check.error ?? 'Coupon is no longer valid.',
      });
    }
  }, [
    step,
    usesDynamicCoupons,
    couponsLoading,
    cart.couponCode,
    coupons,
    totals.subtotalBdt,
    userUsages,
    user?.uid,
    onRemoveCoupon,
  ]);

  const activeGateway = dynamicGateways.find((c) => c.id === paymentMethod);

  const visibleGateways = useMemo(() => {
    if (gatewayFilter === 'all') return dynamicGateways;
    return dynamicGateways.filter((gw) => gw.type === gatewayFilter);
  }, [dynamicGateways, gatewayFilter]);

  const livePayValidation = useMemo(
    () =>
      paymentMethod
        ? validatePayment(
            paymentMethod,
            totals.totalBdt,
            walletBalance,
            senderNumber,
            trxId,
            paymentMethod === 'wallet' ? 'wallet' : activeGateway?.type
          )
        : { valid: false, error: 'Please select a payment method.' },
    [
      paymentMethod,
      totals.totalBdt,
      walletBalance,
      senderNumber,
      trxId,
      activeGateway?.type,
    ]
  );

  const senderInlineError = useMemo(() => {
    if (!paymentMethod || paymentMethod === 'wallet' || paymentMethod === 'emonpay' || !senderTouched) return null;
    const check = validateSenderSubmission(
      paymentMethod,
      senderNumber,
      activeGateway?.type ?? 'mfs'
    );
    return check.valid ? null : (check.error ?? null);
  }, [paymentMethod, senderTouched, senderNumber, activeGateway?.type]);

  const trxInlineError = useMemo(() => {
    if (!paymentMethod || paymentMethod === 'wallet' || paymentMethod === 'emonpay' || !trxTouched) return null;
    const check = validateTrxIdSubmission(trxId);
    return check.valid ? null : (check.error ?? null);
  }, [paymentMethod, trxTouched, trxId]);

  const isPayButtonDisabled =
    submitting ||
    isBanned ||
    !paymentMethod ||
    (paymentMethod === 'wallet' && isWalletInsufficient) ||
    (paymentMethod === 'emonpay' && (!emonpayActive || cart.items.length === 0)) ||
    (paymentMethod !== 'wallet' &&
      paymentMethod !== 'emonpay' &&
      (!senderSubmitted ||
        countdownSeconds <= 0 ||
        !activeGateway ||
        !senderNumber.trim() ||
        !trxId.trim() ||
        !livePayValidation.valid));

  const notifyUser = (type: 'success' | 'error', message: string) => {
    onToast?.(type, message);
    if (type === 'error') {
      onError?.(message);
    }
  };

  const handleBillingChange = (field: BillingFieldKey, value: string) => {
    setTouchedFields((prev) => ({ ...prev, [field]: true }));
    setBilling((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
    if (billingBannerError) {
      setBillingBannerError(null);
    }
  };

  const handleBillingNext = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateBillingDetails(billing);
    if (!check.valid) {
      setFieldErrors(check.fieldErrors);
      setBillingBannerError(
        check.error ?? 'Please complete all required billing fields.'
      );
      return;
    }
    setFieldErrors({});
    setBillingBannerError(null);
    goToStep(2);
  };

  const handleStep2CouponApply = (e: React.FormEvent) => {
    e.preventDefault();
    const candidate = normalizeCouponCode(step2CouponInput);
    if (usesDynamicCoupons) {
      const check = validateDynamicCoupon({
        code: candidate,
        coupons: coupons ?? [],
        subtotalBdt: totals.subtotalBdt,
        userUsages,
        userId: user?.uid,
      });
      if (!check.valid || !check.coupon) {
        setStep2CouponFeedback({
          type: 'error',
          message: check.error ?? 'Invalid coupon',
        });
        return;
      }
      setStep2CouponInput(check.coupon.code);
      onApplyCoupon?.(check.coupon.code);
      setStep2CouponFeedback({
        type: 'success',
        message: `${check.coupon.code} applied — saving ${formatBdt(check.discountBdt)}!`,
      });
      setStep2CouponOpen(false);
      return;
    }

    const legacyTotals = calculateCartTotals(cart.items, candidate);
    if (!legacyTotals.appliedCoupon) {
      setStep2CouponFeedback({
        type: 'error',
        message: legacyTotals.couponError ?? 'Invalid coupon',
      });
      return;
    }
    onApplyCoupon?.(legacyTotals.appliedCoupon.code);
    setStep2CouponFeedback({
      type: 'success',
      message: `${legacyTotals.appliedCoupon.code} applied — saving ${formatBdt(legacyTotals.discountBdt)}!`,
    });
    setStep2CouponOpen(false);
  };

  const handleStep2CouponRemove = () => {
    setStep2CouponInput('');
    setStep2CouponFeedback(null);
    onRemoveCoupon?.();
  };

  const goToStep = (nextStep: CheckoutStepNumber) => {
    setStep(nextStep);
    onStepChange?.(nextStep);
  };

  const handleOrderNext = () => {
    setPaymentError(null);
    if (usesDynamicCoupons && cart.couponCode) {
      const check = validateDynamicCoupon({
        code: cart.couponCode,
        coupons: coupons ?? [],
        subtotalBdt: totals.subtotalBdt,
        userUsages,
        userId: user?.uid,
      });
      if (!check.valid) {
        onRemoveCoupon?.();
        const msg = check.error ?? 'Applied coupon is invalid or expired.';
        setStep2CouponFeedback({ type: 'error', message: msg });
        setPaymentError(msg);
        return;
      }
    }
    if (missingReenteredSecrets.length > 0) {
      const msg = `Please re-enter ${missingReenteredSecrets[0].label} for ${missingReenteredSecrets[0].productTitle} before continuing.`;
      setPaymentError(msg);
      return;
    }
    const step2Check = validateStep2OrderReview({
      agreedToTerms,
      totalBdt: totals.totalBdt,
      minOrderBdt,
      isBanned,
    });
    if (!step2Check.valid) {
      setPaymentError(
        step2Check.error ?? 'Please agree to the terms before continuing.'
      );
      return;
    }
    if (onGoToPayment) {
      setStep(3);
      onGoToPayment(billing);
      return;
    }
    setStep(3);
  };

  const handleCopyText = async (
    value: string,
    kind: 'number' | 'amount',
    successMessage: string
  ) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(kind);
      notifyUser('success', successMessage);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setCopiedKey(kind);
      notifyUser('success', successMessage);
    }
  };

  const handleSenderNumberSubmit = () => {
    if (!activeGateway) return;
    setPaymentError(null);
    setSenderTouched(true);
    const check = validateSenderSubmission(
      activeGateway.id,
      senderNumber,
      activeGateway.type
    );
    if (!check.valid) {
      setPaymentError(check.error ?? 'Please enter a valid sender number.');
      return;
    }
    setSenderSubmitted(true);
    setTrxTouched(false);
  };

  const handleTrxIdSubmit = () => {
    if (!activeGateway) return;
    setPaymentError(null);
    setTrxTouched(true);
    const check = validateTrxIdSubmission(trxId);
    if (!check.valid) {
      setTrxSubmitted(false);
      setPaymentError(check.error ?? 'Please enter a valid Transaction ID.');
      return;
    }
    setTrxSubmitted(true);
    notifyUser(
      'success',
      `Transaction ID ${trxId.trim()} verified — click Pay ${totals.totalBdt.toLocaleString('en-US')} BDT to submit your order.`
    );
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setPaymentError(null);
    if (paymentMethod !== 'emonpay') {
      setSenderTouched(true);
      if (paymentMethod && paymentMethod !== 'wallet' && !senderSubmitted) {
        handleSenderNumberSubmit();
        return;
      }
      setTrxTouched(true);
    }

    if (!user) {
      setPaymentError('Please sign in to place an order.');
      onRequestSignIn('Please sign in to proceed to checkout.');
      return;
    }

    if (isBanned) {
      const msg =
        'Your account is suspended from placing new orders. Contact Support for review.';
      setPaymentError(msg);
      notifyUser('error', msg);
      return;
    }

    if (cart.items.length === 0) {
      setPaymentError('Your cart is empty.');
      return;
    }

    if (missingReenteredSecrets.length > 0) {
      const msg = `Please re-enter ${missingReenteredSecrets[0].label} for ${missingReenteredSecrets[0].productTitle} before placing your order.`;
      setPaymentError(msg);
      notifyUser('error', msg);
      setStep(2);
      return;
    }

    const billingCheck = validateBillingDetails(billing);
    if (!billingCheck.valid) {
      setFieldErrors(billingCheck.fieldErrors);
      setBillingBannerError(
        billingCheck.error ?? 'Please complete all billing details.'
      );
      setStep(1);
      return;
    }

    const minOrderCheck = validateMinOrderAmount(totals.totalBdt, minOrderBdt);
    if (!minOrderCheck.valid) {
      const msg = minOrderCheck.error ?? 'Order amount is below minimum limit.';
      setPaymentError(msg);
      notifyUser('error', msg);
      return;
    }

    if (!paymentMethod) {
      const msg = 'Please select a payment method first.';
      setPaymentError(msg);
      notifyUser('error', msg);
      return;
    }

    if (paymentMethod !== 'wallet' && paymentMethod !== 'emonpay' && countdownSeconds <= 0) {
      const msg =
        'Payment session timer expired. Restart the 60-minute timer before submitting.';
      setPaymentError(msg);
      notifyUser('error', msg);
      return;
    }

    if (usesDynamicCoupons && cart.couponCode) {
      const finalCouponCheck = validateDynamicCoupon({
        code: cart.couponCode,
        coupons: coupons ?? [],
        subtotalBdt: totals.subtotalBdt,
        userUsages,
        userId: user.uid,
      });
      if (!finalCouponCheck.valid) {
        onRemoveCoupon?.();
        const msg = finalCouponCheck.error ?? 'Coupon is no longer valid.';
        setPaymentError(msg);
        notifyUser('error', msg);
        return;
      }
    }

    const payCheck = validatePayment(
      paymentMethod,
      totals.totalBdt,
      walletBalance,
      senderNumber,
      trxId,
      paymentMethod === 'wallet' ? 'wallet' : activeGateway?.type
    );
    if (!payCheck.valid) {
      const msg = payCheck.error ?? 'Check your payment details.';
      setPaymentError(msg);
      notifyUser('error', msg);
      return;
    }

    if (paymentMethod === 'emonpay') {
      if (!emonpayActive) {
        const msg = `${AUTOMATED_GATEWAY_DISPLAY_NAME} is currently disabled.`;
        setPaymentError(msg);
        notifyUser('error', msg);
        return;
      }
      setSubmitting(true);
      try {
        const cleanBilling: BillingDetails = {
          name: billing.name.trim(),
          email: billing.email.trim(),
          phone: billing.phone.trim(),
          address: billing.address.trim(),
        };
        const idToken = await user.getIdToken();
        const res = await fetch('/api/emonpay/create', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            items: itemsWithInMemorySecrets,
            couponCode: totals.appliedCoupon?.code ?? '',
            billing: cleanBilling,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          payment_url?: string;
          error?: string;
        };
        if (!res.ok || !data.payment_url) {
          throw new Error(
            data.error || `Unable to create ${AUTOMATED_GATEWAY_DISPLAY_NAME} checkout session.`
          );
        }
        if (!data.payment_url.startsWith('https://')) {
          throw new Error(`Invalid ${AUTOMATED_GATEWAY_DISPLAY_NAME} checkout redirect URL.`);
        }
        window.location.href = data.payment_url;
      } catch (err) {
        const msg =
          err instanceof Error && err.message.trim()
            ? err.message
            : `Unable to initiate ${AUTOMATED_GATEWAY_DISPLAY_NAME} payment right now.`;
        setPaymentError(msg);
        notifyUser('error', msg);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSubmitting(true);
    try {
      const cleanBilling: BillingDetails = {
        name: billing.name.trim(),
        email: billing.email.trim(),
        phone: billing.phone.trim(),
        address: billing.address.trim(),
      };

      const result = await submitCartCheckout({
        user,
        items: itemsWithInMemorySecrets,
        couponCode: totals.appliedCoupon?.code ?? '',
        totalDiscountBdt: totals.discountBdt,
        customerName: cleanBilling.name,
        billingEmail: cleanBilling.email,
        billingPhone: cleanBilling.phone,
        billingAddress: cleanBilling.address,
        paymentMethod,
        senderNumber: paymentMethod === 'wallet' ? '' : senderNumber,
        trxId: paymentMethod === 'wallet' ? '' : trxId,
      });

      // Quietly save missing/updated phone & address on profile for future checkouts
      if (
        onProfileUpdated &&
        (cleanBilling.phone !== (profile.phone ?? '').trim() ||
          cleanBilling.address !== (profile.address ?? '').trim())
      ) {
        void updateUserProfileDetails(
          user,
          {
            displayName:
              profile.displayName?.trim() || cleanBilling.name || 'Customer',
            phone: cleanBilling.phone,
            address: cleanBilling.address,
            defaultFreeFireUid: profile.defaultFreeFireUid ?? '',
            defaultPubgUid: profile.defaultPubgUid ?? '',
          },
          result.newWalletBalance ?? walletBalance,
          profile.role ?? 'user',
          Boolean(profile.isBanned)
        )
          .then((updatedProfile) => onProfileUpdated(updatedProfile))
          .catch((err) => logError('profile sync after checkout', err));
      }

      setConfirmedOrders(result.orders);
      setConfirmedBilling(cleanBilling);
      setSenderNumber('');
      setSenderSubmitted(false);
      setTrxId('');
      setTrxSubmitted(false);
      setSenderTouched(false);
      setTrxTouched(false);
      setReenteredSecrets({});
      onOrdersPlaced(
        result.orders,
        result.feedItems,
        result.newWalletBalance,
        cleanBilling
      );
    } catch (err) {
      const msg =
        err instanceof Error && err.message.trim()
          ? err.message
          : generalSettings?.orderErrorMessage ||
            'Unable to complete checkout right now.';
      setPaymentError(msg);
      notifyUser('error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedOrders && confirmedOrders.length > 0) {
    return (
      <OrderSuccessView
        orders={confirmedOrders}
        billing={confirmedBilling}
        paymentMethods={paymentMethods}
        onGoToOrders={onGoToOrders}
        onContinueShopping={() => {
          setConfirmedOrders(null);
          setConfirmedBilling(null);
          onBackToStore();
        }}
      />
    );
  }

  if (!user) {
    return (
      <section
        aria-label="Checkout authentication required"
        data-testid="checkout-auth-required"
        className="max-w-lg mx-auto my-8 bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-8 text-center space-y-4 text-slate-100 shadow-2xl"
      >
        <div className="w-12 h-12 mx-auto rounded-xl bg-[var(--primary-color)]/20 border border-[var(--primary-border)]/30 flex items-center justify-center text-[var(--primary-accent-light)]">
          <UserIcon className="w-6 h-6" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h1 className="font-display text-xl font-bold text-white">
            Sign in to continue checkout
          </h1>
          <p className="text-sm text-slate-400">
            Please sign in to your account to pre-fill billing details and place
            your order.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => onRequestSignIn('Please sign in to proceed to checkout.')}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
          >
            <LogIn className="w-4 h-4" aria-hidden="true" />
            <span>Sign In / Register</span>
          </button>
          <button
            type="button"
            onClick={onBackToCart}
            className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold rounded-xl transition-colors cursor-pointer"
          >
            Back to Cart
          </button>
        </div>
      </section>
    );
  }

  if (cart.items.length === 0) {
    return (
      <section
        aria-label="Empty cart checkout"
        className="max-w-xl mx-auto my-6 bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-10 text-center space-y-4 text-slate-100"
      >
        <div className="w-14 h-14 rounded-2xl bg-slate-800 border border-slate-700 text-[var(--primary-accent-light)] flex items-center justify-center mx-auto">
          <ShoppingCart className="w-7 h-7" aria-hidden="true" />
        </div>
        <h1 className="font-display text-xl font-bold text-white">
          Your cart is empty
        </h1>
        <p className="text-sm text-slate-400">
          Add at least one top-up package to your cart before starting checkout.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={onBackToCart}
            className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold rounded-xl transition-colors cursor-pointer"
          >
            Return to Cart
          </button>
          <button
            type="button"
            onClick={onBackToStore}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
          >
            <span>Browse Top-Ups</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </section>
    );
  }

  const isProfilePrefilled = Boolean(
    profile.displayName || profile.email || profile.phone || profile.address
  );

  return (
    <section
      aria-label="Checkout"
      data-testid="checkout-page"
      className="space-y-6 text-slate-100"
    >
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--card-border-dark)] pb-4">
        <div className="space-y-1">
          <button
            type="button"
            disabled={submitting}
            onClick={onBackToCart}
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-400 hover:text-[var(--primary-accent-light)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to Cart</span>
          </button>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            Checkout
          </h1>
        </div>
      </div>

      {/* Step Indicator: 1 Billing → 2 Order → 3 Payment */}
      <nav
        aria-label="Checkout steps"
        data-testid="checkout-stepper"
        className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-3 sm:p-4"
      >
        <ol className="grid grid-cols-3 gap-2 sm:gap-4 items-center">
          {CHECKOUT_STEPS.map((item, idx) => {
            const isActive = step === item.step;
            const isCompleted = step > item.step;
            const isClickable = item.step < step && !submitting;

            return (
              <li key={item.step} className="flex items-center gap-1.5 sm:gap-3 min-w-0">
                <button
                  type="button"
                  disabled={!isClickable}
                  aria-current={isActive ? 'step' : undefined}
                  data-testid={`checkout-step-tab-${item.step}`}
                  onClick={() => {
                    if (isClickable) goToStep(item.step);
                  }}
                  className={`flex-1 min-w-0 flex items-center gap-2 sm:gap-3 px-2.5 sm:px-3.5 py-2 sm:py-2.5 rounded-xl border text-left transition-colors ${
                    isActive
                      ? 'bg-[var(--primary-color)]/20 border-[var(--primary-border)] text-white'
                      : isCompleted
                        ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200 hover:bg-emerald-500/15 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer'
                        : 'bg-slate-950/80 border-[var(--card-border-dark)] text-slate-400 cursor-default'
                  }`}
                >
                  <span
                    className={`w-6 h-6 sm:w-7 sm:h-7 rounded-lg font-mono-tabular text-xs font-bold flex items-center justify-center shrink-0 ${
                      isActive
                        ? 'bg-[var(--primary-color)] text-white'
                        : isCompleted
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {isCompleted ? (
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      item.step
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs sm:text-sm font-bold truncate">
                      {item.label}
                    </span>
                    <span className="hidden sm:block text-[11px] text-slate-400 truncate">
                      {item.description}
                    </span>
                  </span>
                </button>
                {idx < CHECKOUT_STEPS.length - 1 && (
                  <ArrowRight
                    className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-600 shrink-0"
                    aria-hidden="true"
                  />
                )}
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Main Content + Summary Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-5">
          {/* STEP 1: BILLING */}
          {step === 1 && (
            <form
              onSubmit={handleBillingNext}
              noValidate
              aria-label="Step 1 Billing form"
              data-testid="checkout-step-1"
              className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-5 sm:p-6 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--card-border-dark)] pb-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--primary-accent-light)]">
                    Step 1 of 3
                  </p>
                  <h2 className="font-display text-xl font-bold text-white">
                    Billing Details
                  </h2>
                </div>
                {isProfilePrefilled && (
                  <span className="text-xs font-medium text-emerald-400">
                    Pre-filled from your profile
                  </span>
                )}
              </div>

              {billingBannerError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-950/70 border border-rose-800 text-xs font-medium text-rose-200"
                >
                  {billingBannerError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="checkout-billing-name"
                    className="block text-sm font-medium text-slate-200 mb-1.5"
                  >
                    Name
                  </label>
                  <div className="relative">
                    <UserIcon
                      className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="checkout-billing-name"
                      name="name"
                      type="text"
                      required
                      maxLength={80}
                      value={billing.name}
                      onChange={(e) =>
                        handleBillingChange('name', e.target.value)
                      }
                      aria-invalid={Boolean(fieldErrors.name)}
                      placeholder="Your full name"
                      className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] focus:border-[var(--primary-color)]"
                    />
                  </div>
                  {fieldErrors.name && (
                    <p className="mt-1 text-xs text-rose-400">
                      {fieldErrors.name}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="checkout-billing-email"
                    className="block text-sm font-medium text-slate-200 mb-1.5"
                  >
                    Email
                  </label>
                  <div className="relative">
                    <Mail
                      className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="checkout-billing-email"
                      name="email"
                      type="email"
                      required
                      maxLength={120}
                      value={billing.email}
                      onChange={(e) =>
                        handleBillingChange('email', e.target.value)
                      }
                      aria-invalid={Boolean(fieldErrors.email)}
                      placeholder="you@example.com"
                      className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] focus:border-[var(--primary-color)]"
                    />
                  </div>
                  {fieldErrors.email && (
                    <p className="mt-1 text-xs text-rose-400">
                      {fieldErrors.email}
                    </p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="checkout-billing-phone"
                    className="block text-sm font-medium text-slate-200 mb-1.5"
                  >
                    Phone
                  </label>
                  <div className="relative">
                    <Phone
                      className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="checkout-billing-phone"
                      name="phone"
                      type="tel"
                      required
                      maxLength={20}
                      value={billing.phone}
                      onChange={(e) =>
                        handleBillingChange('phone', e.target.value)
                      }
                      aria-invalid={Boolean(fieldErrors.phone)}
                      placeholder="017XXXXXXXX"
                      className="w-full pl-9 pr-3.5 py-2.5 text-sm font-mono-tabular bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] focus:border-[var(--primary-color)]"
                    />
                  </div>
                  {fieldErrors.phone && (
                    <p className="mt-1 text-xs text-rose-400">
                      {fieldErrors.phone}
                    </p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="checkout-billing-address"
                    className="block text-sm font-medium text-slate-200 mb-1.5"
                  >
                    Address
                  </label>
                  <div className="relative">
                    <MapPin
                      className="w-4 h-4 text-slate-400 absolute left-3 top-3.5 pointer-events-none"
                      aria-hidden="true"
                    />
                    <textarea
                      id="checkout-billing-address"
                      name="address"
                      rows={3}
                      required
                      maxLength={300}
                      value={billing.address}
                      onChange={(e) =>
                        handleBillingChange('address', e.target.value)
                      }
                      aria-invalid={Boolean(fieldErrors.address)}
                      placeholder="House, Road, Area, City (e.g. Mirpur 10, Dhaka)"
                      className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] focus:border-[var(--primary-color)] resize-y"
                    />
                  </div>
                  {fieldErrors.address && (
                    <p className="mt-1 text-xs text-rose-400">
                      {fieldErrors.address}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--card-border-dark)]">
                <button
                  type="button"
                  onClick={onBackToCart}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  <span>Back to Cart</span>
                </button>
                <button
                  type="submit"
                  data-testid="checkout-step1-next"
                  className="inline-flex items-center gap-2 px-6 py-2.5 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-color)]"
                >
                  <span>Next</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </form>
          )}

          {/* STEP 2: ORDER REVIEW */}
          {step === 2 && (
            <div
              aria-label="Step 2 Your order summary"
              data-testid="checkout-step-2"
              className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-5 sm:p-6 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--card-border-dark)] pb-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--primary-accent-light)]">
                    Step 2 of 3
                  </p>
                  <h2 className="font-display text-xl font-bold text-white">
                    Your order
                  </h2>
                </div>
                <span className="font-mono-tabular text-xs font-semibold text-slate-400">
                  {totals.itemCount} {totals.itemCount === 1 ? 'item' : 'items'}
                </span>
              </div>

              {paymentError && (
                <div
                  role="alert"
                  data-testid="checkout-step2-error"
                  className="p-3 rounded-xl bg-rose-950/70 border border-rose-800 text-xs font-medium text-rose-200"
                >
                  {paymentError}
                </div>
              )}

              {/* Billing Recap */}
              <div className="bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] rounded-xl p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1 text-xs">
                  <p className="font-semibold uppercase tracking-wider text-slate-400">
                    Billing To
                  </p>
                  <p className="text-sm font-semibold text-white">
                    {billing.name}
                  </p>
                  <p className="text-slate-300">
                    {billing.email} ·{' '}
                    <span className="font-mono-tabular">{billing.phone}</span>
                  </p>
                  <p className="text-slate-400">{billing.address}</p>
                </div>
                <button
                  type="button"
                  onClick={() => goToStep(1)}
                  className="text-xs font-semibold text-[var(--primary-accent-light)] hover:text-[var(--primary-accent-light)] whitespace-nowrap self-start cursor-pointer"
                >
                  Edit Billing
                </button>
              </div>

              {/* Structured "Your order" Item & Totals Summary */}
              <div
                data-testid="your-order-summary"
                className="border border-[var(--card-border-dark)] rounded-xl overflow-hidden bg-slate-950/70"
              >
                <div className="divide-y divide-slate-800">
                  {cart.items.map((item) => {
                    const thumbProduct = buildThumbnailProduct(item);
                    const display = extractCartItemOrderDisplay(item);

                    return (
                      <div key={item.id} className="p-4 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="flex items-start gap-3.5 min-w-0">
                            <ProductArtwork
                              product={thumbProduct}
                              className="w-14 h-14 rounded-xl shrink-0 border border-[var(--card-border-dark)]"
                            />
                            <div className="min-w-0">
                              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                Product
                              </p>
                              <p className="font-display text-sm sm:text-base font-bold text-white break-words">
                                {display.productTitle}
                              </p>
                              <p className="text-xs font-medium text-[var(--primary-accent-light)]">
                                {display.packageLabel}
                              </p>
                            </div>
                          </div>

                          <div className="text-left sm:text-right shrink-0">
                            <p className="font-mono-tabular text-base font-bold text-white">
                              {formatBdt(display.lineSubtotalBdt)}
                            </p>
                            <p className="font-mono-tabular text-[11px] text-slate-400">
                              {formatBdt(display.unitPriceBdt)} each
                            </p>
                          </div>
                        </div>

                        <dl className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2.5 border-t border-slate-800/70 text-xs">
                          <div className="bg-slate-900/70 border border-slate-800/80 rounded-lg px-3 py-2">
                            <dt className="text-[11px] uppercase tracking-wider text-slate-400">
                              Account type
                            </dt>
                            <dd className="mt-0.5 font-semibold text-slate-100 break-words">
                              {display.accountType}
                            </dd>
                          </div>
                          <div className="bg-slate-900/70 border border-slate-800/80 rounded-lg px-3 py-2">
                            <dt className="text-[11px] uppercase tracking-wider text-slate-400">
                              Account details
                            </dt>
                            <dd className="mt-0.5 font-mono-tabular font-medium text-slate-100 break-all">
                              {display.accountDetails}
                            </dd>
                          </div>
                          <div className="bg-slate-900/70 border border-slate-800/80 rounded-lg px-3 py-2">
                            <dt className="text-[11px] uppercase tracking-wider text-slate-400">
                              Quantity
                            </dt>
                            <dd className="mt-0.5 font-mono-tabular font-semibold text-white">
                              {display.quantity}
                            </dd>
                          </div>
                        </dl>
                        {item.orderDetails &&
                          Object.entries(item.orderDetails).some(
                            ([, v]) => String(v ?? '').trim() === REDACTED_CART_PLACEHOLDER
                          ) && (
                            <div className="mt-2.5 p-3 rounded-lg bg-amber-950/40 border border-amber-700/60 space-y-2">
                              <p className="text-xs font-medium text-amber-200">
                                For your security, account passwords are not saved across reloads. Please re-enter below:
                              </p>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                {Object.entries(item.orderDetails)
                                  .filter(([, v]) => String(v ?? '').trim() === REDACTED_CART_PLACEHOLDER)
                                  .map(([label]) => (
                                    <div key={label}>
                                      <label
                                        htmlFor={`reenter-${item.id}-${label}`}
                                        className="block text-[11px] font-semibold text-amber-100 mb-1"
                                      >
                                        {label} <span className="text-rose-400">*</span>
                                      </label>
                                      <input
                                        id={`reenter-${item.id}-${label}`}
                                        type="password"
                                        autoComplete="new-password"
                                        value={reenteredSecrets[item.id]?.[label] ?? ''}
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          setReenteredSecrets((prev) => ({
                                            ...prev,
                                            [item.id]: {
                                              ...(prev[item.id] ?? {}),
                                              [label]: val,
                                            },
                                          }));
                                          if (paymentError) setPaymentError(null);
                                        }}
                                        placeholder={`Re-enter ${label}`}
                                        className="w-full px-3 py-2 text-xs bg-slate-950 border border-amber-600/60 text-white placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                                      />
                                    </div>
                                  ))}
                              </div>
                            </div>
                          )}
                      </div>
                    );
                  })}
                </div>

                {/* Totals breakdown inside Your order summary */}
                <dl className="bg-[var(--page-bg-dark)] border-t border-[var(--card-border-dark)] p-4 space-y-2 text-sm">
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-slate-400">Subtotal</dt>
                    <dd className="font-mono-tabular font-semibold text-slate-100">
                      {formatBdt(totals.subtotalBdt)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-slate-400 inline-flex flex-wrap items-center gap-2">
                      <span>Coupon discount</span>
                      {totals.appliedCoupon && (
                        <>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-950/70 border border-emerald-800/80 font-mono-tabular text-[11px] font-semibold text-emerald-300">
                            <Tag className="w-3 h-3" aria-hidden="true" />
                            {totals.appliedCoupon.code}
                          </span>
                          <button
                            type="button"
                            onClick={handleStep2CouponRemove}
                            data-testid="checkout-step2-remove-coupon"
                            className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-rose-400 hover:text-rose-300 cursor-pointer"
                          >
                            <X className="w-3 h-3" aria-hidden="true" />
                            <span>Remove coupon</span>
                          </button>
                        </>
                      )}
                    </dt>
                    <dd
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
                  <div className="flex items-baseline justify-between gap-4 pt-2 border-t border-[var(--card-border-dark)]">
                    <dt className="font-semibold text-white">Total</dt>
                    <dd
                      data-testid="checkout-step2-total"
                      className="font-mono-tabular text-lg font-bold text-white"
                    >
                      {formatBdt(totals.totalBdt)}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Step 2 Coupon Toggle / Applied Box */}
              <div className="p-3.5 rounded-xl bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] space-y-3">
                {totals.appliedCoupon ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-emerald-300 font-medium">
                      Coupon{' '}
                      <strong className="font-mono-tabular text-white">
                        {totals.appliedCoupon.code}
                      </strong>{' '}
                      applied (-{formatBdt(totals.discountBdt)})
                    </span>
                    <button
                      type="button"
                      onClick={handleStep2CouponRemove}
                      className="text-xs font-semibold text-rose-400 hover:text-rose-300 cursor-pointer"
                    >
                      Remove coupon
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      data-testid="checkout-step2-coupon-toggle"
                      onClick={() => setStep2CouponOpen((prev) => !prev)}
                      className="text-xs sm:text-sm font-medium text-[var(--primary-accent-light)] hover:text-white underline-offset-4 hover:underline cursor-pointer text-left"
                    >
                      Have a coupon? Click here to enter your code
                    </button>

                    {step2CouponOpen && (
                      <form
                        onSubmit={handleStep2CouponApply}
                        className="flex gap-2 pt-1"
                      >
                        <input
                          type="text"
                          data-testid="checkout-step2-coupon-input"
                          value={step2CouponInput}
                          onChange={(e) =>
                            setStep2CouponInput(e.target.value.toUpperCase())
                          }
                          placeholder="Coupon code"
                          className="flex-1 min-w-0 px-3 py-2 text-xs sm:text-sm font-mono-tabular uppercase bg-[var(--card-bg-dark)] border border-slate-700 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                        />
                        <button
                          type="submit"
                          data-testid="checkout-step2-coupon-apply"
                          className="px-4 py-2 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-white text-xs font-semibold rounded-xl cursor-pointer shrink-0"
                        >
                          Apply coupon
                        </button>
                      </form>
                    )}
                  </>
                )}

                {step2CouponFeedback && (
                  <div
                    role={
                      step2CouponFeedback.type === 'error' ? 'alert' : 'status'
                    }
                    className={`p-2.5 rounded-lg text-xs font-medium border ${
                      step2CouponFeedback.type === 'error'
                        ? 'bg-rose-950/60 border-rose-800/80 text-rose-300'
                        : 'bg-emerald-950/60 border-emerald-800/80 text-emerald-300'
                    }`}
                  >
                    {step2CouponFeedback.message}
                  </div>
                )}
              </div>

              {/* Terms Checkbox */}
              <div className="p-3.5 rounded-xl bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)]">
                <label
                  htmlFor="checkout-agree-terms"
                  className="flex items-start gap-3 cursor-pointer select-none"
                >
                  <input
                    id="checkout-agree-terms"
                    data-testid="checkout-agree-terms"
                    type="checkbox"
                    checked={agreedToTerms}
                    onChange={(e) => {
                      setAgreedToTerms(e.target.checked);
                      if (paymentError) {
                        setPaymentError(null);
                      }
                    }}
                    className="mt-0.5 h-4 w-4 rounded border-slate-700 bg-[var(--card-bg-dark)] text-[var(--primary-color)] focus:ring-2 focus:ring-[var(--primary-color)] focus:ring-offset-0 cursor-pointer shrink-0"
                  />
                  <span className="text-sm text-slate-200 leading-snug">
                    <span className="font-semibold text-white">
                      I agree to terms
                    </span>{' '}
                    <span className="text-xs text-slate-400 block mt-0.5">
                      I confirm the account details above are accurate and accept
                      the digital delivery &amp; terms of service.
                    </span>
                  </span>
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--card-border-dark)]">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentError(null);
                      setStep(1);
                    }}
                    data-testid="checkout-step2-previous"
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold rounded-xl transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                    <span>Previous</span>
                  </button>
                  <button
                    type="button"
                    onClick={onBackToCart}
                    data-testid="checkout-step2-back-to-cart"
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[var(--page-bg-dark)] hover:bg-slate-800 border border-slate-700 text-slate-200 text-sm font-semibold rounded-xl transition-colors cursor-pointer"
                  >
                    <ShoppingCart className="w-4 h-4" aria-hidden="true" />
                    <span>Back to cart</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleOrderNext}
                  data-testid="checkout-step2-next"
                  className="inline-flex items-center gap-2 px-6 py-2.5 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-color)]"
                >
                  <span>Place order</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: PAYMENT */}
          {step === 3 && (
            <form
              onSubmit={handlePlaceOrder}
              noValidate
              aria-label="Step 3 Payment form"
              data-testid="checkout-step-3"
              className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-5 sm:p-6 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--card-border-dark)] pb-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--primary-accent-light)]">
                    Step 3 of 3
                  </p>
                  <h2 className="font-display text-xl font-bold text-white">
                    Payment Options
                  </h2>
                </div>
                <div className="flex items-center gap-3">
                  <div
                    data-testid="payment-countdown-timer"
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium ${
                      countdownSeconds <= 300
                        ? 'bg-rose-950/70 border-rose-700 text-rose-200'
                        : 'bg-[var(--page-bg-dark)] border-[var(--card-border-dark)] text-slate-300'
                    }`}
                  >
                    <Clock
                      className={`w-3.5 h-3.5 ${
                        countdownSeconds <= 300
                          ? 'text-rose-400'
                          : 'text-amber-400'
                      }`}
                      aria-hidden="true"
                    />
                    <span>Waiting for your payment...</span>
                    <span className="font-mono-tabular font-bold text-white">
                      {formatCountdownMmSs(countdownSeconds)}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={onGoToWallet}
                    className="text-xs font-semibold text-[var(--primary-accent-light)] hover:text-[var(--primary-accent-light)] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                  >
                    Add Wallet Money
                  </button>
                </div>
              </div>

              {paymentError && (
                <div
                  role="alert"
                  data-testid="checkout-step3-error"
                  className="p-3 rounded-xl bg-rose-950/70 border border-rose-800 text-xs font-medium text-rose-200 flex items-start gap-2"
                >
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{paymentError}</span>
                </div>
              )}

              {/* Gateway Filter Tabs */}
              <div
                role="tablist"
                aria-label="Filter payment options"
                className="flex flex-wrap items-center gap-2"
              >
                {PAYMENT_FILTER_TABS.map((tab) => {
                  const active = gatewayFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      disabled={submitting}
                      onClick={() => setGatewayFilter(tab.id)}
                      className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer disabled:opacity-50 ${
                        active
                          ? 'bg-[var(--primary-color)] border-[var(--primary-border)] text-white'
                          : 'bg-[var(--page-bg-dark)] border-[var(--card-border-dark)] text-slate-300 hover:border-slate-700 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {/* Responsive Payment Options Grid */}
              {paymentMethodsLoading ? (
                <SkeletonPaymentGrid count={6} />
              ) : (
                <div className="space-y-3">
                  {paymentMethodsError && dynamicGateways.length === 0 && (
                    <div
                      role="alert"
                      data-testid="checkout-payment-error-banner"
                      className="p-4 rounded-xl bg-rose-950/35 border border-rose-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-2.5 text-xs text-rose-200">
                        <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{paymentMethodsError}</span>
                      </div>
                      {onRetryPaymentMethods && (
                        <button
                          type="button"
                          onClick={onRetryPaymentMethods}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                        >
                          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Retry</span>
                        </button>
                      )}
                    </div>
                  )}
                <div
                  role="group"
                  aria-label="Payment Options"
                  data-testid="checkout-payment-grid"
                  className="grid grid-cols-2 md:grid-cols-3 gap-3"
                >
                  {gatewayFilter === 'all' && emonpayActive && (
                    <button
                      type="button"
                      disabled={submitting}
                      aria-pressed={paymentMethod === 'emonpay'}
                      data-testid="payment-option-emonpay"
                      onClick={() => {
                        setPaymentError(null);
                        setPaymentMethod('emonpay');
                        setSenderSubmitted(false);
                        setTrxSubmitted(false);
                        setSenderTouched(false);
                        setTrxTouched(false);
                      }}
                      className={`p-4 rounded-xl border-2 text-left transition-all flex flex-col justify-between gap-3 cursor-pointer ${
                        paymentMethod === 'emonpay'
                          ? 'border-[var(--primary-border)] bg-[var(--primary-color)]/20 text-white ring-2 ring-[var(--primary-color)] shadow-lg shadow-[var(--primary-dark)]/40'
                          : 'border-[var(--card-border-dark)] bg-[var(--page-bg-dark)] text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <div className="flex items-center gap-3 min-w-0">
                          {brandLogoUrl?.trim() && !brandLogoFailed ? (
                            <span className="w-8 h-8 rounded-lg bg-[var(--card-bg-dark)] border border-slate-700 overflow-hidden inline-flex items-center justify-center shrink-0 p-1">
                              <img
                                src={brandLogoUrl.trim()}
                                alt=""
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-contain"
                                onError={() => setBrandLogoFailed(true)}
                              />
                            </span>
                          ) : (
                            <span className="w-8 h-8 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-cyan-300 inline-flex items-center justify-center shrink-0">
                              <Zap className="w-4 h-4" aria-hidden="true" />
                            </span>
                          )}
                          <span className="text-xs sm:text-sm font-semibold truncate">
                            {AUTOMATED_GATEWAY_DISPLAY_NAME}
                          </span>
                        </div>
                        {paymentMethod === 'emonpay' && (
                          <span className="w-5 h-5 rounded-full bg-[var(--primary-color)] text-white inline-flex items-center justify-center shrink-0">
                            <Check className="w-3 h-3" aria-hidden="true" />
                          </span>
                        )}
                      </div>

                      <div className="space-y-1">
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-cyan-300">
                          Instant Auto Verify
                        </span>
                        <p className="text-[11px] text-slate-400 line-clamp-2 break-words leading-snug">
                          {AUTOMATED_GATEWAY_DESCRIPTION}
                        </p>
                      </div>
                    </button>
                  )}

                  {gatewayFilter === 'all' && walletGateway.active && (
                    <button
                      type="button"
                      disabled={submitting || isWalletInsufficient}
                      aria-pressed={paymentMethod === 'wallet'}
                      data-testid="payment-option-wallet"
                      onClick={() => {
                        setPaymentError(null);
                        setPaymentMethod('wallet');
                        setSenderSubmitted(false);
                        setTrxSubmitted(false);
                      }}
                      className={`p-4 rounded-xl border-2 text-left transition-all flex flex-col justify-between gap-3 ${
                        isWalletInsufficient
                          ? 'border-slate-800/70 bg-slate-950/60 text-slate-500 opacity-65 cursor-not-allowed'
                          : paymentMethod === 'wallet'
                            ? 'border-[var(--primary-border)] bg-[var(--primary-color)]/20 text-white ring-2 ring-[var(--primary-color)] shadow-lg shadow-[var(--primary-dark)]/40 cursor-pointer'
                            : 'border-[var(--card-border-dark)] bg-[var(--page-bg-dark)] text-slate-300 hover:border-slate-600 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <div className="flex items-center gap-3 min-w-0">
                          {walletGateway.logoUrl && !failedLogos.wallet ? (
                            <span className="w-8 h-8 rounded-lg bg-[var(--card-bg-dark)] border border-slate-700 overflow-hidden inline-flex items-center justify-center shrink-0 p-1">
                              <img
                                src={walletGateway.logoUrl}
                                alt=""
                                className="w-full h-full object-contain"
                                onError={() =>
                                  setFailedLogos((prev) => ({
                                    ...prev,
                                    wallet: true,
                                  }))
                                }
                              />
                            </span>
                          ) : (
                            <span className="w-8 h-8 rounded-lg bg-[var(--primary-color)]/25 border border-[var(--primary-border)]/40 text-[var(--primary-accent-light)] inline-flex items-center justify-center shrink-0">
                              <Wallet className="w-4 h-4" aria-hidden="true" />
                            </span>
                          )}
                          <span className="text-xs sm:text-sm font-semibold truncate">
                            {walletGateway.name}
                          </span>
                        </div>
                        {paymentMethod === 'wallet' && (
                          <span className="w-5 h-5 rounded-full bg-[var(--primary-color)] text-white inline-flex items-center justify-center shrink-0">
                            <Check className="w-3 h-3" aria-hidden="true" />
                          </span>
                        )}
                      </div>

                      <div className="space-y-1">
                        <span
                          className={`block font-mono-tabular text-xs font-bold ${
                            isWalletInsufficient
                              ? 'text-rose-400'
                              : 'text-[var(--primary-accent-light)]'
                          }`}
                        >
                          Balance: {formatBdt(walletBalance)}
                        </span>
                        <p className="text-[11px] text-slate-400 line-clamp-2 break-words leading-snug">
                          {isWalletInsufficient ? (
                            <span className="text-rose-400 font-medium">
                              Insufficient balance (need {formatBdt(totals.totalBdt)})
                            </span>
                          ) : (
                            walletGateway.shortDescription
                          )}
                        </p>
                      </div>
                    </button>
                  )}

                  {visibleGateways.map((gw) => {
                    const selected = paymentMethod === gw.id;
                    const showLogoImg = Boolean(gw.logoUrl) && !failedLogos[gw.id];

                    return (
                      <button
                        key={gw.id}
                        type="button"
                        disabled={submitting}
                        aria-pressed={selected}
                        data-testid={`payment-option-${gw.id}`}
                        onClick={() => {
                          setPaymentError(null);
                          setPaymentMethod(gw.id);
                          setSenderSubmitted(false);
                          setTrxSubmitted(false);
                          setTrxId('');
                          setSenderTouched(false);
                          setTrxTouched(false);
                        }}
                        className={`p-4 rounded-xl border-2 text-left transition-all flex flex-col justify-between gap-3 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
                          selected
                            ? 'border-[var(--primary-border)] bg-[var(--primary-color)]/20 text-white ring-2 ring-[var(--primary-color)] shadow-lg shadow-[var(--primary-dark)]/40'
                            : 'border-[var(--card-border-dark)] bg-[var(--page-bg-dark)] text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 min-w-0">
                          <div className="flex items-center gap-3 min-w-0">
                            {showLogoImg ? (
                              <span className="w-8 h-8 rounded-lg bg-[var(--card-bg-dark)] border border-slate-700 overflow-hidden inline-flex items-center justify-center shrink-0 p-1">
                                <img
                                  src={gw.logoUrl}
                                  alt=""
                                  className="w-full h-full object-contain"
                                  onError={() =>
                                    setFailedLogos((prev) => ({
                                      ...prev,
                                      [gw.id]: true,
                                    }))
                                  }
                                />
                              </span>
                            ) : (
                              <span
                                className={`w-8 h-8 rounded-lg ${gw.colorClass} text-[11px] font-bold inline-flex items-center justify-center shrink-0`}
                                aria-hidden="true"
                              >
                                {gw.type === 'bank' ? (
                                  <Building2 className="w-4 h-4" />
                                ) : (
                                  gw.badgeText
                                )}
                              </span>
                            )}
                            <span className="text-xs sm:text-sm font-semibold truncate">
                              {gw.name}
                            </span>
                          </div>
                          {selected && (
                            <span className="w-5 h-5 rounded-full bg-[var(--primary-color)] text-white inline-flex items-center justify-center shrink-0">
                              <Check className="w-3 h-3" aria-hidden="true" />
                            </span>
                          )}
                        </div>

                        <p className="text-[11px] text-slate-400 line-clamp-2 break-words leading-snug">
                          {gw.shortDescription}
                        </p>
                      </button>
                    );
                  })}
                </div>
                </div>
              )}

              {!paymentMethodsLoading && !paymentMethod && (
                <div
                  data-testid="payment-selection-prompt"
                  className="p-4 rounded-xl bg-slate-950/80 border border-dashed border-slate-700 text-xs sm:text-sm text-slate-300 flex items-center gap-2.5"
                >
                  <Info className="w-4 h-4 text-[var(--primary-accent-light)] shrink-0" aria-hidden="true" />
                  <span>
                    Select a payment option above to view account details and enable payment.
                  </span>
                </div>
              )}

              {paymentMethod === 'emonpay' && (
                <div
                  data-testid="emonpay-payment-panel"
                  className="p-4 sm:p-5 rounded-xl bg-[var(--page-bg-dark)] border border-cyan-500/40 space-y-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-display text-sm font-bold text-white">
                      <ShieldCheck className="w-4 h-4 text-cyan-300 shrink-0" aria-hidden="true" />
                      <span>{AUTOMATED_GATEWAY_DISPLAY_NAME}</span>
                    </div>
                    <span className="px-2 py-0.5 rounded-md bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 text-[11px] font-semibold">
                      Auto Verified
                    </span>
                  </div>
                  <p className="text-slate-300 leading-relaxed">
                    Click <strong className="text-white">Pay {totals.totalBdt.toLocaleString('en-US')} BDT with {AUTOMATED_GATEWAY_DISPLAY_NAME}</strong> below to open the secure checkout page ({AUTOMATED_GATEWAY_DESCRIPTION}). No manual TrxID submission is required.
                  </p>
                  <p className="text-slate-400 font-mono-tabular">
                    Payable Total:{' '}
                    <span className="font-bold text-cyan-300">
                      {formatBdt(totals.totalBdt)}
                    </span>{' '}
                    · Receipt email:{' '}
                    <span className="text-slate-200">{billing.email.trim() || user.email}</span>
                  </p>
                </div>
              )}

              {paymentMethod === 'wallet' && (
                <div
                  data-testid="wallet-payment-panel"
                  className="p-4 rounded-xl bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <p className="font-semibold text-white">
                      Pay from Joldi Wallet
                    </p>
                    <p className="text-slate-400">
                      Current balance:{' '}
                      <span className="font-mono-tabular font-semibold text-[var(--primary-accent-light)]">
                        {formatBdt(walletBalance)}
                      </span>{' '}
                      · Payable:{' '}
                      <span className="font-mono-tabular font-semibold text-white">
                        {formatBdt(totals.totalBdt)}
                      </span>
                    </p>
                    {isWalletInsufficient && (
                      <p className="text-rose-400 font-medium">
                        Insufficient balance. Select another payment option above or add money to your wallet.
                      </p>
                    )}
                  </div>
                  {isWalletInsufficient && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={onGoToWallet}
                      className="px-3.5 py-2 bg-[var(--primary-color)]/20 hover:bg-[var(--primary-color)]/30 border border-[var(--primary-border)]/40 text-[var(--primary-light)] font-semibold rounded-lg shrink-0 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      Add Money
                    </button>
                  )}
                </div>
              )}

              {activeGateway && paymentMethod !== 'emonpay' && !senderSubmitted && (
                <div
                  data-testid="sender-number-step"
                  className="p-4 sm:p-5 rounded-xl bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--card-border-dark)] pb-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {activeGateway.logoUrl && !failedLogos[activeGateway.id] ? (
                        <span className="w-9 h-9 rounded-lg bg-[var(--card-bg-dark)] border border-slate-700 overflow-hidden inline-flex items-center justify-center shrink-0 p-1">
                          <img
                            src={activeGateway.logoUrl}
                            alt={activeGateway.name}
                            className="w-full h-full object-contain"
                          />
                        </span>
                      ) : (
                        <span
                          className={`w-9 h-9 rounded-lg ${activeGateway.colorClass} text-xs font-bold inline-flex items-center justify-center shrink-0`}
                          aria-hidden="true"
                        >
                          {activeGateway.badgeText}
                        </span>
                      )}
                      <div className="min-w-0">
                        <h3 className="font-display text-base font-bold text-white truncate">
                          {activeGateway.name}
                        </h3>
                        <p className="text-xs text-slate-400">
                          Step 1: Enter the {activeGateway.name} number you will pay from
                        </p>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-md bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] text-[11px] font-semibold uppercase tracking-wider text-[var(--primary-accent-light)]">
                      {activeGateway.type}
                    </span>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label
                        htmlFor="checkout-sender-number"
                        className="block text-xs font-medium text-slate-300 mb-1.5"
                      >
                        {activeGateway.senderLabel}
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2.5">
                        <input
                          id="checkout-sender-number"
                          name="senderNumber"
                          type="text"
                          required
                          disabled={submitting}
                          maxLength={32}
                          value={senderNumber}
                          onBlur={() => setSenderTouched(true)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleSenderNumberSubmit();
                            }
                          }}
                          onChange={(e) => {
                            setSenderNumber(e.target.value);
                            if (paymentError) setPaymentError(null);
                          }}
                          aria-invalid={Boolean(senderInlineError)}
                          placeholder={activeGateway.senderPlaceholder}
                          className="flex-1 px-3.5 py-2.5 text-sm font-mono-tabular bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] rounded-xl text-white placeholder:text-slate-500 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                        />
                        <button
                          type="button"
                          disabled={submitting}
                          data-testid="submit-sender-number-btn"
                          onClick={handleSenderNumberSubmit}
                          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-semibold rounded-xl transition-colors cursor-pointer shrink-0"
                        >
                          <span>Continue to Payment Instructions</span>
                          <ArrowRight className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                      {senderInlineError && (
                        <p className="mt-1.5 text-[11px] text-rose-400">
                          {senderInlineError}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {activeGateway && paymentMethod !== 'emonpay' && senderSubmitted && (
                <div
                  data-testid="payment-instruction-page"
                  className="p-4 sm:p-5 rounded-xl bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] space-y-4"
                >
                  {/* Method Title + Sender Summary + Waiting Timer */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--card-border-dark)] pb-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {activeGateway.logoUrl && !failedLogos[activeGateway.id] ? (
                        <span className="w-9 h-9 rounded-lg bg-[var(--card-bg-dark)] border border-slate-700 overflow-hidden inline-flex items-center justify-center shrink-0 p-1">
                          <img
                            src={activeGateway.logoUrl}
                            alt={activeGateway.name}
                            className="w-full h-full object-contain"
                          />
                        </span>
                      ) : (
                        <span
                          className={`w-9 h-9 rounded-lg ${activeGateway.colorClass} text-xs font-bold inline-flex items-center justify-center shrink-0`}
                          aria-hidden="true"
                        >
                          {activeGateway.badgeText}
                        </span>
                      )}
                      <div className="min-w-0">
                        <h3 className="font-display text-base font-bold text-white truncate">
                          {activeGateway.name} — Payment Instructions
                        </h3>
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400">
                          <span>
                            Paying from:{' '}
                            <span className="font-mono-tabular font-semibold text-slate-200">
                              {senderNumber.trim()}
                            </span>
                          </span>
                          <button
                            type="button"
                            disabled={submitting}
                            data-testid="edit-sender-number-btn"
                            onClick={() => {
                              setSenderSubmitted(false);
                              setTrxSubmitted(false);
                              setPaymentError(null);
                            }}
                            className="text-[var(--primary-accent-light)] hover:text-[var(--primary-accent-light)] font-semibold underline underline-offset-2 cursor-pointer"
                          >
                            Edit number
                          </button>
                        </div>
                      </div>
                    </div>
                    <div
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium ${
                        countdownSeconds <= 300
                          ? 'bg-rose-950/70 border-rose-700 text-rose-200'
                          : 'bg-[var(--card-bg-dark)] border-[var(--card-border-dark)] text-slate-200'
                      }`}
                    >
                      <Clock
                        className={`w-3.5 h-3.5 ${
                          countdownSeconds <= 300
                            ? 'text-rose-400'
                            : 'text-amber-400'
                        }`}
                        aria-hidden="true"
                      />
                      <span>Waiting for your payment...</span>
                      <span className="font-mono-tabular font-bold text-white">
                        {formatCountdownMmSs(countdownSeconds)}
                      </span>
                    </div>
                  </div>

                  {/* (1) Info Box */}
                  <div
                    data-testid="payment-instructions-box"
                    className="p-3.5 rounded-xl bg-amber-950/35 border border-amber-700/50 text-xs sm:text-sm text-amber-100 flex items-start gap-2.5 leading-relaxed"
                  >
                    <Info
                      className="w-4 h-4 text-amber-400 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="space-y-1">
                      <p className="font-semibold text-amber-50">
                        {formatDefaultSendMoneyInstruction(
                          activeGateway.name,
                          totals.totalBdt
                        )}
                      </p>
                      {activeGateway.instructions && (
                        <p className="text-xs text-amber-200/85">
                          {interpolateGatewayInstructions(
                            activeGateway.instructions,
                            {
                              amount: formatBdt(totals.totalBdt),
                              total: totals.totalBdt,
                              method: activeGateway.name,
                              number: activeGateway.number,
                              accountName: activeGateway.accountName,
                            }
                          )}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* (2) SEND MONEY TO THIS NUMBER & (3) SEND EXACTLY Boxes */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)]">
                      <div className="flex items-center gap-3 min-w-0">
                        {activeGateway.type === 'qr' &&
                          (() => {
                            const qrImgSrc = resolveGatewayQrImageUrl(activeGateway);
                            if (!qrImgSrc || failedLogos[`${activeGateway.id}-qr`]) {
                              return null;
                            }
                            return (
                              <div
                                className="w-24 h-24 sm:w-28 sm:h-28 rounded-xl bg-white p-1.5 shrink-0 flex items-center justify-center border border-slate-200 shadow-xs overflow-hidden"
                                aria-label={`${activeGateway.name} QR code`}
                              >
                                <img
                                  src={qrImgSrc}
                                  alt={`${activeGateway.name} QR code`}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-contain"
                                  onError={() =>
                                    setFailedLogos((prev) => ({
                                      ...prev,
                                      [`${activeGateway.id}-qr`]: true,
                                    }))
                                  }
                                />
                              </div>
                            );
                          })()}
                        <div className="min-w-0">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            SEND MONEY TO THIS NUMBER
                          </p>
                          <p
                            data-testid="gateway-receiving-number"
                            className="font-mono-tabular text-sm sm:text-base font-bold text-white mt-0.5 break-all"
                          >
                            {activeGateway.number}
                          </p>
                          {activeGateway.accountName && (
                            <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                              {activeGateway.accountName}
                            </p>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={submitting}
                        data-testid="copy-gateway-number"
                        onClick={() =>
                          void handleCopyText(
                            activeGateway.number.replace(/-/g, ''),
                            'number',
                            `Copied ${activeGateway.name} receiving number!`
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 rounded-lg shrink-0 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        {copiedKey === 'number' ? (
                          <>
                            <Check
                              className="w-3.5 h-3.5 text-emerald-400"
                              aria-hidden="true"
                            />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Copy Number</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)]">
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          SEND EXACTLY
                        </p>
                        <p
                          data-testid="gateway-exact-amount"
                          className="font-mono-tabular text-sm sm:text-base font-bold text-emerald-300 mt-0.5"
                        >
                          ৳{totals.totalBdt.toLocaleString('en-US')} BDT
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={submitting}
                        data-testid="copy-gateway-amount"
                        onClick={() =>
                          void handleCopyText(
                            String(totals.totalBdt),
                            'amount',
                            `Copied exact amount (${totals.totalBdt} BDT)!`
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 rounded-lg shrink-0 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        {copiedKey === 'amount' ? (
                          <>
                            <Check
                              className="w-3.5 h-3.5 text-emerald-400"
                              aria-hidden="true"
                            />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Copy Amount</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {countdownSeconds <= 0 && (
                    <div
                      role="alert"
                      className="p-3 rounded-xl bg-rose-950/70 border border-rose-800 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-200"
                    >
                      <span>
                        Payment countdown expired. Refresh the session timer before completing payment.
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setCountdownSeconds(PAYMENT_COUNTDOWN_SECONDS);
                          setPaymentError(null);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-rose-800 hover:bg-rose-700 text-white font-semibold rounded-lg cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" aria-hidden="true" />
                        <span>Restart 60:00 Timer</span>
                      </button>
                    </div>
                  )}

                  {/* (5) TrxID Input Field + Submit Transaction ID Button */}
                  <div className="p-3.5 rounded-xl bg-slate-900/90 border border-[var(--card-border-dark)] space-y-2.5">
                    <label
                      htmlFor="checkout-trx-id"
                      className="block text-xs font-medium text-slate-300"
                    >
                      TrxID (Transaction ID)
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <input
                        id="checkout-trx-id"
                        name="trxId"
                        type="text"
                        required
                        disabled={submitting}
                        maxLength={40}
                        value={trxId}
                        onBlur={() => setTrxTouched(true)}
                        onChange={(e) => {
                          setTrxId(e.target.value);
                          if (trxSubmitted) setTrxSubmitted(false);
                          if (paymentError) setPaymentError(null);
                        }}
                        aria-invalid={Boolean(trxInlineError)}
                        placeholder={activeGateway.trxPlaceholder}
                        className="flex-1 px-3.5 py-2.5 text-sm font-mono-tabular bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] rounded-xl text-white placeholder:text-slate-500 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                      />
                      <button
                        type="button"
                        disabled={submitting}
                        data-testid="submit-trx-id-btn"
                        onClick={handleTrxIdSubmit}
                        className={`inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-xl border transition-colors cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed ${
                          trxSubmitted
                            ? 'bg-emerald-600/20 border-emerald-500 text-emerald-200'
                            : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-white'
                        }`}
                      >
                        {trxSubmitted && (
                          <Check className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                        )}
                        <span>Submit Transaction ID</span>
                      </button>
                    </div>
                    {trxInlineError && (
                      <p className="text-[11px] text-rose-400">
                        {trxInlineError}
                      </p>
                    )}
                    {trxSubmitted && !trxInlineError && (
                      <p
                        data-testid="trx-id-confirmed"
                        className="text-xs text-emerald-300 font-medium"
                      >
                        Transaction ID {trxId.trim()} ready. Click Pay{' '}
                        {totals.totalBdt.toLocaleString('en-US')} BDT below to complete your order.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Footer Actions + Merchant Help Links */}
              <div className="space-y-3 pt-2 border-t border-[var(--card-border-dark)]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => goToStep(2)}
                    data-testid="checkout-step3-previous"
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed text-slate-200 text-sm font-semibold rounded-xl transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                    <span>Previous</span>
                  </button>
                  <button
                    type="submit"
                    disabled={isPayButtonDisabled}
                    data-testid="checkout-place-order"
                    className="inline-flex items-center gap-2 px-6 py-2.5 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-color)]"
                  >
                    {submitting ? (
                      <>
                        <Loader2
                          className="w-4 h-4 animate-spin"
                          aria-hidden="true"
                        />
                        <span>
                          {paymentMethod === 'emonpay'
                            ? `Connecting to ${AUTOMATED_GATEWAY_DISPLAY_NAME}...`
                            : 'Processing Payment...'}
                        </span>
                      </>
                    ) : (
                      <>
                        <CreditCard className="w-4 h-4" aria-hidden="true" />
                        <span>
                          {paymentMethod === 'emonpay'
                            ? `Pay ${totals.totalBdt.toLocaleString('en-US')} BDT with ${AUTOMATED_GATEWAY_DISPLAY_NAME}`
                            : `Pay ${totals.totalBdt.toLocaleString('en-US')} BDT`}
                        </span>
                      </>
                    )}
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400 pt-1">
                  <a
                    href="#cart"
                    data-testid="payment-cancel-return"
                    onClick={(e) => {
                      e.preventDefault();
                      if (!submitting) onBackToCart();
                    }}
                    className={`hover:text-slate-200 underline-offset-4 hover:underline ${
                      submitting ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
                    }`}
                  >
                    Cancel and return to merchant
                  </a>

                  {onGoToSupport ? (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={onGoToSupport}
                      className="inline-flex items-center gap-1 text-[var(--primary-accent-light)] hover:text-[var(--primary-accent-light)] disabled:opacity-50 cursor-pointer"
                    >
                      <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Need help?</span>
                    </button>
                  ) : supportSettings?.whatsappNumber ? (
                    <a
                      href={`https://wa.me/${supportSettings.whatsappNumber.replace(/[^0-9]/g, '')}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[var(--primary-accent-light)] hover:text-[var(--primary-accent-light)]"
                    >
                      <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Need help?</span>
                    </a>
                  ) : null}
                </div>
              </div>
            </form>
          )}
        </div>

        {/* Right Sidebar: Persistent Order Totals */}
        <aside className="lg:col-span-4 lg:sticky lg:top-24 space-y-4">
          <div className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-white inline-flex items-center gap-2">
                <ShoppingBag
                  className="w-4 h-4 text-[var(--primary-accent-light)]"
                  aria-hidden="true"
                />
                <span>Order Summary</span>
              </h2>
              <span className="font-mono-tabular text-xs text-slate-400">
                {totals.itemCount} {totals.itemCount === 1 ? 'item' : 'items'}
              </span>
            </div>

            <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1 border-b border-[var(--card-border-dark)] pb-3">
              {cart.items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-start justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-100 truncate">
                      {item.productTitle}
                    </p>
                    <p className="text-slate-400 truncate">
                      {item.packageLabel} × {item.quantity}
                    </p>
                  </div>
                  <span className="font-mono-tabular font-semibold text-slate-200 shrink-0">
                    {formatBdt(item.unitPriceBdt * item.quantity)}
                  </span>
                </div>
              ))}
            </div>

            {totals.appliedCoupon && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-emerald-950/50 border border-emerald-800/70 text-xs text-emerald-300">
                <span className="inline-flex items-center gap-1.5 font-mono-tabular font-semibold">
                  <Tag className="w-3.5 h-3.5" aria-hidden="true" />
                  {totals.appliedCoupon.code}
                </span>
                <span>-{formatBdt(totals.discountBdt)}</span>
              </div>
            )}

            <dl className="space-y-2 text-sm border-b border-[var(--card-border-dark)] pb-3">
              <div className="flex items-center justify-between">
                <dt className="text-slate-400">Subtotal</dt>
                <dd className="font-mono-tabular font-semibold text-slate-100">
                  {formatBdt(totals.subtotalBdt)}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-400">Discount</dt>
                <dd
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
              <span className="text-sm font-medium text-slate-300">Total</span>
              <span className="font-mono-tabular text-2xl font-bold text-white">
                {formatBdt(totals.totalBdt)}
              </span>
            </div>

            <p className="flex items-center justify-center gap-1.5 text-xs text-slate-400 pt-1">
              <ShieldCheck
                className="w-4 h-4 text-emerald-400"
                aria-hidden="true"
              />
              <span>24/7 verified automated delivery</span>
            </p>
          </div>
        </aside>
      </div>
    </section>
  );
}
