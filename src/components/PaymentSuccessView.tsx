import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  LogIn,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { OrderRecord, PaymentMethodConfig } from '../types/store';
import { formatPaymentMethodLabel } from '../utils/checkoutLogic';
import { formatBdt } from '../utils/orderLogic';

interface PaymentSuccessViewProps {
  user: User | null;
  authLoading: boolean;
  paymentMethods?: PaymentMethodConfig[];
  onPaymentVerified: (verifiedOrders: OrderRecord[], result: VerifiedEmonPayResponse) => void;
  onGoToWallet?: () => void;
  onRequestSignIn: (notice?: string) => void;
  onGoToOrders: () => void;
  onBackToCheckout: () => void;
  onContinueShopping: () => void;
}

export interface VerifiedEmonPayResponse {
  type?: 'order' | 'deposit';
  ok?: boolean;
  verified?: boolean;
  alreadyProcessed?: boolean;
  orderId?: string;
  orderNumber?: string;
  transactionId?: string;
  paidAmount?: number;
  orderStatus?: string;
  gatewayStatus?: string;
  error?: string;
  orders?: OrderRecord[];
}

function parsePaymentReturnParams(search: string): {
  orderId: string;
  transactionId: string;
} {
  const normalized = (search || '').replace(/\?(?=.)/g, (_m, offset) =>
    offset === 0 ? '?' : '&'
  );
  const params = new URLSearchParams(normalized);
  const orderId = (
    params.get('orderId') ||
    params.get('order_id') ||
    ''
  ).trim();
  const transactionId = (
    params.get('transactionId') ||
    params.get('transaction_id') ||
    params.get('trx_id') ||
    params.get('trxId') ||
    params.get('payment_id') ||
    params.get('invoice_id') ||
    ''
  ).trim();
  return { orderId, transactionId };
}

export function PaymentSuccessView({
  user,
  authLoading,
  paymentMethods,
  onPaymentVerified,
  onGoToWallet,
  onRequestSignIn,
  onGoToOrders,
  onBackToCheckout,
  onContinueShopping,
}: PaymentSuccessViewProps) {
  const initialParams = useMemo(
    () =>
      typeof window !== 'undefined'
        ? parsePaymentReturnParams(window.location.search)
        : { orderId: '', transactionId: '' },
    []
  );

  const isDeposit = useMemo(
    () => typeof window !== 'undefined' && /[?&]type=deposit/.test(window.location.search),
    []
  );

  const [verifying, setVerifying] = useState<boolean>(false);
  const [verifiedData, setVerifiedData] =
    useState<VerifiedEmonPayResponse | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [attemptCounter, setAttemptCounter] = useState<number>(0);
  const lastVerifiedKeyRef = useRef<string | null>(null);
  const onPaymentVerifiedRef = useRef(onPaymentVerified);
  onPaymentVerifiedRef.current = onPaymentVerified;

  const hasParams = Boolean(initialParams.orderId || initialParams.transactionId);

  useEffect(() => {
    if (authLoading || !user || !hasParams) return;

    const requestKey = `${user.uid}:${initialParams.orderId}:${initialParams.transactionId}:${attemptCounter}`;
    if (lastVerifiedKeyRef.current === requestKey) return;
    lastVerifiedKeyRef.current = requestKey;

    let cancelled = false;
    setVerifying(true);
    setVerifyError(null);

    void (async () => {
      try {
        const idToken = await user.getIdToken();
        const res = await fetch('/api/emonpay/verify', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            orderId: initialParams.orderId,
            transactionId: initialParams.transactionId,
          }),
        });

        const payload = (await res
          .json()
          .catch(() => ({}))) as VerifiedEmonPayResponse;

        if (cancelled) return;

        if (!res.ok || !payload.verified) {
          throw new Error(
            payload.error ||
              'Payment could not be verified yet. Please retry or check your order history.'
          );
        }

        setVerifiedData(payload);
        onPaymentVerifiedRef.current(
          Array.isArray(payload.orders) ? payload.orders : [],
          payload
        );
      } catch (err) {
        if (cancelled) return;
        setVerifyError(
          err instanceof Error
            ? err.message
            : 'Unable to verify your automatic payment transaction right now.'
        );
      } finally {
        if (!cancelled) {
          setVerifying(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    authLoading,
    user,
    hasParams,
    initialParams.orderId,
    initialParams.transactionId,
    attemptCounter,
  ]);

  if (!hasParams) {
    return (
      <section
        aria-label="Missing payment verification details"
        data-testid="payment-success-missing"
        className="max-w-lg mx-auto my-8 bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-8 text-center space-y-4 text-slate-100 shadow-2xl"
      >
        <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-300 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-6 h-6" aria-hidden="true" />
        </div>
        <h1 className="font-display text-xl font-bold text-white">
          Missing Payment Reference
        </h1>
        <p className="text-sm text-slate-300">
          No order or transaction ID was included in this redirect URL.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={isDeposit ? onGoToWallet : onGoToOrders}
            className="px-5 py-2.5 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-white text-sm font-semibold rounded-xl cursor-pointer"
          >
            {isDeposit ? 'Go to Wallet' : 'View My Orders'}
          </button>
          <button
            type="button"
            onClick={isDeposit ? onGoToWallet : onBackToCheckout}
            className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold rounded-xl cursor-pointer"
          >
            {isDeposit ? 'Back to Wallet' : 'Back to Checkout'}
          </button>
        </div>
      </section>
    );
  }

  if (authLoading || verifying) {
    return (
      <section
        aria-label="Verifying JoldiTopUp Automatic Gateway payment"
        data-testid="payment-success-verifying"
        role="status"
        aria-live="polite"
        className="max-w-lg mx-auto my-8 bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-8 text-center space-y-4 text-slate-100 shadow-2xl"
      >
        <div className="w-14 h-14 rounded-2xl bg-[var(--primary-color)]/20 border border-[var(--primary-border)]/40 text-[var(--primary-accent-light)] flex items-center justify-center mx-auto">
          <Loader2 className="w-7 h-7 animate-spin" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h1 className="font-display text-xl font-bold text-white">
            Verifying Payment...
          </h1>
          <p className="text-sm text-slate-300">
            Confirming your payment status with JoldiTopUp Automatic Gateway. Please keep this page open.
          </p>
        </div>
        {(initialParams.orderId || initialParams.transactionId) && (
          <div className="p-3 rounded-xl bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] text-xs font-mono-tabular text-slate-400 space-y-1">
            {initialParams.orderId && <p>Order Ref: {initialParams.orderId}</p>}
            {initialParams.transactionId && (
              <p>Txn ID: {initialParams.transactionId}</p>
            )}
          </div>
        )}
      </section>
    );
  }

  if (!user) {
    return (
      <section
        aria-label="Sign in to verify payment"
        data-testid="payment-success-auth-required"
        className="max-w-lg mx-auto my-8 bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-8 text-center space-y-4 text-slate-100 shadow-2xl"
      >
        <div className="w-12 h-12 rounded-xl bg-[var(--primary-color)]/20 border border-[var(--primary-border)]/40 text-[var(--primary-accent-light)] flex items-center justify-center mx-auto">
          <ShieldCheck className="w-6 h-6" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h1 className="font-display text-xl font-bold text-white">
            Sign in to verify your payment
          </h1>
          <p className="text-sm text-slate-300">
            For account security, sign in with the account used at checkout so we can verify your automatic payment transaction.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() =>
              onRequestSignIn('Sign in to confirm your JoldiTopUp Automatic Gateway payment.')
            }
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-white text-sm font-semibold rounded-xl cursor-pointer"
          >
            <LogIn className="w-4 h-4" aria-hidden="true" />
            <span>Sign In to Verify</span>
          </button>
          <button
            type="button"
            onClick={onContinueShopping}
            className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold rounded-xl cursor-pointer"
          >
            Back to Store
          </button>
        </div>
      </section>
    );
  }

  if (verifyError || !verifiedData?.verified) {
    return (
      <section
        aria-label="Payment verification failed"
        data-testid="payment-success-error"
        className="max-w-lg mx-auto my-8 bg-[var(--card-bg-dark)] border border-rose-500/40 glass-card-dark rounded-2xl p-8 text-center space-y-4 text-slate-100 shadow-2xl"
      >
        <div className="w-12 h-12 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-6 h-6" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h1 className="font-display text-xl font-bold text-white">
            Payment Not Confirmed Yet
          </h1>
          <p className="text-sm text-rose-200">
            {verifyError || 'JoldiTopUp Automatic Gateway verification did not confirm completion.'}
          </p>
        </div>
        <div className="p-3 rounded-xl bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] text-xs font-mono-tabular text-slate-400 space-y-1">
          {initialParams.orderId && <p>Order Ref: {initialParams.orderId}</p>}
          {initialParams.transactionId && (
            <p>Txn ID: {initialParams.transactionId}</p>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => setAttemptCounter((c) => c + 1)}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-white text-sm font-semibold rounded-xl cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            <span>Re-verify Payment</span>
          </button>
          <button
            type="button"
            onClick={isDeposit ? onGoToWallet : onGoToOrders}
            className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold rounded-xl cursor-pointer"
          >
            {isDeposit ? 'Go to Wallet' : 'My Orders'}
          </button>
          <button
            type="button"
            onClick={isDeposit ? onGoToWallet : onBackToCheckout}
            className="px-4 py-2.5 bg-slate-900 border border-slate-700 hover:bg-slate-800 text-slate-300 text-sm font-semibold rounded-xl cursor-pointer"
          >
            {isDeposit ? 'Back to Wallet' : 'Back to Checkout'}
          </button>
        </div>
      </section>
    );
  }

  if (verifiedData.type === 'deposit') {
    return (
      <section
        aria-label="Wallet deposit verified"
        data-testid="payment-success-deposit"
        className="max-w-lg mx-auto my-8 bg-[var(--card-bg-dark)] border border-emerald-500/35 glass-card-dark rounded-2xl p-8 text-center space-y-4 text-slate-100 shadow-2xl"
      >
        <CheckCircle2 className="w-12 h-12 mx-auto text-emerald-300" aria-hidden="true" />
        <h1 className="font-display text-2xl font-bold text-white">Money Added to Wallet</h1>
        <p className="text-sm text-slate-300">
          {formatBdt(verifiedData.paidAmount ?? 0)} has been credited to your wallet.
        </p>
        <p className="text-xs font-mono-tabular text-slate-400 break-all">
          Txn ID: {verifiedData.transactionId}
        </p>
        <button
          type="button"
          onClick={onGoToWallet}
          className="px-5 py-2.5 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-white text-sm font-semibold rounded-xl cursor-pointer"
        >
          Go to Wallet
        </button>
      </section>
    );
  }

  const orders = verifiedData.orders ?? [];

  return (
    <section
      aria-label="JoldiTopUp Automatic Gateway payment verified"
      data-testid="payment-success-verified"
      className="max-w-2xl mx-auto my-6 bg-[var(--card-bg-dark)] border border-emerald-500/35 glass-card-dark rounded-2xl p-6 sm:p-8 space-y-6 shadow-2xl text-slate-100"
    >
      <div className="text-center space-y-3">
        <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-9 h-9" aria-hidden="true" />
        </div>
        <h1 className="font-display text-2xl font-bold text-white">
          Payment Verified &amp; Order Confirmed!
        </h1>
        <p className="text-sm text-slate-300 max-w-md mx-auto">
          Your JoldiTopUp Automatic Gateway payment has been verified automatically and your order is now queued for top-up delivery.
        </p>
      </div>

      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] text-xs">
        <div>
          <dt className="text-slate-400">Order Number</dt>
          <dd className="mt-0.5 font-mono-tabular font-bold text-white">
            #{verifiedData.orderNumber || orders[0]?.orderNumber || initialParams.orderId}
          </dd>
        </div>
        <div>
          <dt className="text-slate-400">Payment Gateway</dt>
          <dd className="mt-0.5 font-semibold text-cyan-300">
            {formatPaymentMethodLabel('emonpay', paymentMethods)}
          </dd>
        </div>
        <div>
          <dt className="text-slate-400">Transaction ID</dt>
          <dd className="mt-0.5 font-mono-tabular font-semibold text-slate-200 break-all">
            {verifiedData.transactionId || initialParams.transactionId || 'Verified'}
          </dd>
        </div>
        <div>
          <dt className="text-slate-400">Paid Amount &amp; Status</dt>
          <dd className="mt-0.5 font-mono-tabular font-bold text-emerald-300">
            {formatBdt(
              verifiedData.paidAmount ??
                orders.reduce((s, o) => s + o.amountBdt, 0)
            )}{' '}
            · {verifiedData.orderStatus || orders[0]?.status || 'Processing'}
          </dd>
        </div>
      </dl>

      {orders.length > 0 && (
        <div className="space-y-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Confirmed Top-Up Items ({orders.length})
          </h2>
          <div className="divide-y divide-[var(--card-border-dark)] rounded-xl border border-[var(--card-border-dark)] bg-[var(--page-bg-dark)] overflow-hidden">
            {orders.map((ord) => (
              <div
                key={ord.id}
                className="p-3.5 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-white truncate">
                    {ord.productTitle} — {ord.packageLabel}
                  </p>
                  <p className="font-mono-tabular text-slate-400 mt-0.5">
                    #{ord.orderNumber} · UID: {ord.playerUid}
                    {ord.zoneId ? ` (${ord.zoneId})` : ''}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-mono-tabular font-bold text-white">
                    {formatBdt(ord.amountBdt)}
                  </p>
                  <p className="text-[11px] font-semibold text-emerald-300">
                    {ord.status}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <button
          type="button"
          onClick={isDeposit ? onGoToWallet : onGoToOrders}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-white text-sm font-semibold rounded-xl cursor-pointer"
        >
          <ShoppingBag className="w-4 h-4" aria-hidden="true" />
          <span>Track in My Orders</span>
        </button>
        <button
          type="button"
          onClick={onContinueShopping}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold rounded-xl cursor-pointer"
        >
          <span>Continue Shopping</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
