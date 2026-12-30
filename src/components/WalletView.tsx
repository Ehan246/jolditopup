import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Info,
  Landmark,
  Lock,
  QrCode,
  Receipt,
  RefreshCw,
  Smartphone,
  Wallet,
  Zap,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { subscribeDepositMethods, subscribeEmonPayDeposit } from '../services/realtimeCmsService';
import { submitWalletDeposit } from '../services/storeService';
import type {
  DepositMethodConfig,
  DepositRecord,
  GeneralSettings,
  MfsChannel,
  OrderRecord,
  PaymentMethodId,
  RefundRequest,
} from '../types/store';
import { formatCheckoutInstructions } from '../utils/adminLogic';
import {
  EMONPAY_DEPOSIT_DEFAULTS,
  isEmonPayFlagEnabled,
  type EmonPayDepositConfig,
} from '../utils/emonpayDeposit';
import { buildWalletTransactions } from '../utils/dashboardLogic';
import { formatBdt, validateDepositInput } from '../utils/orderLogic';
import {
  getActiveSortedDepositMethods,
  mapMfsChannelsToDepositMethods,
  resolveDepositMethodChannelType,
} from '../utils/paymentGatewayUtils';
import { SkeletonDepositMethodGrid } from './Skeletons';

interface WalletViewProps {
  user: User | null;
  walletBalance: number;
  depositMethods?: DepositMethodConfig[];
  depositMethodsLoading?: boolean;
  depositMethodsError?: string | null;
  onRetryDepositMethods?: () => void;
  mfsChannels?: MfsChannel[];
  generalSettings?: GeneralSettings;
  brandLogoUrl?: string;
  isBanned?: boolean;
  orders: OrderRecord[];
  deposits: DepositRecord[];
  refundRequests?: RefundRequest[];
  onDepositCompleted: (deposit: DepositRecord, newBalance?: number) => void;
  onToast?: (type: 'success' | 'error', message: string) => void;
}

interface DepositSubmissionSummary {
  depositNumber: string;
  methodName: string;
  amountBdt: number;
  senderNumber: string;
  trxId: string;
  status: string;
}

const AMOUNT_PRESETS = [100, 200, 500, 1000, 2000, 5000];

function getMethodVisualStyle(type: string): {
  bgClass: string;
  badge: string;
} {
  const lower = type.toLowerCase();
  if (lower.includes('bkash')) {
    return { bgClass: 'bg-pink-600/20 text-pink-300 border-pink-500/30', badge: 'bK' };
  }
  if (lower.includes('nagad')) {
    return { bgClass: 'bg-orange-600/20 text-orange-300 border-orange-500/30', badge: 'NG' };
  }
  if (lower.includes('rocket')) {
    return { bgClass: 'bg-fuchsia-600/20 text-fuchsia-300 border-fuchsia-500/30', badge: 'RK' };
  }
  if (lower.includes('upay')) {
    return { bgClass: 'bg-sky-600/20 text-sky-300 border-sky-500/30', badge: 'UP' };
  }
  if (lower.includes('bank')) {
    return { bgClass: 'bg-emerald-600/20 text-emerald-300 border-emerald-500/30', badge: 'BK' };
  }
  return { bgClass: 'theme-badge-soft', badge: 'PM' };
}

export function WalletView({
  user,
  walletBalance,
  depositMethods,
  depositMethodsLoading,
  depositMethodsError = null,
  onRetryDepositMethods,
  mfsChannels,
  generalSettings,
  brandLogoUrl,
  isBanned = false,
  orders,
  deposits,
  refundRequests = [],
  onDepositCompleted,
  onToast,
}: WalletViewProps) {
  const shouldSelfSubscribe =
    depositMethods === undefined &&
    mfsChannels === undefined &&
    typeof window !== 'undefined';

  const [rtdbMethods, setRtdbMethods] = useState<DepositMethodConfig[]>([]);
  const [rtdbLoading, setRtdbLoading] = useState<boolean>(shouldSelfSubscribe);
  const [rtdbError, setRtdbError] = useState<string | null>(null);
  const [rtdbRetryKey, setRtdbRetryKey] = useState<number>(0);

  useEffect(() => {
    if (!shouldSelfSubscribe) return;
    setRtdbLoading(true);
    setRtdbError(null);
    const unsubscribe = subscribeDepositMethods(
      (methods) => {
        setRtdbMethods(methods);
        setRtdbError(null);
        setRtdbLoading(false);
      },
      (errMessage) => {
        setRtdbError(
          errMessage || 'Unable to load deposit methods right now. Please retry.'
        );
        setRtdbLoading(false);
      }
    );
    return () => unsubscribe();
  }, [shouldSelfSubscribe, rtdbRetryKey]);

  const resolvedMethods = useMemo<DepositMethodConfig[]>(() => {
    if (depositMethods !== undefined) {
      return depositMethods;
    }
    if (mfsChannels !== undefined) {
      return mapMfsChannelsToDepositMethods(
        mfsChannels,
        generalSettings?.minWalletDepositBdt ?? 100,
        50000
      );
    }
    return rtdbMethods;
  }, [depositMethods, mfsChannels, rtdbMethods, generalSettings?.minWalletDepositBdt]);

  const isLoadingMethods =
    depositMethodsLoading !== undefined ? depositMethodsLoading : rtdbLoading;
  const resolvedDepositError =
    depositMethods !== undefined ? depositMethodsError : rtdbError;
  const handleRetryDepositMethods =
    depositMethods !== undefined
      ? onRetryDepositMethods
      : () => setRtdbRetryKey((prev) => prev + 1);

  const activeMethods = useMemo(
    () => getActiveSortedDepositMethods(resolvedMethods).filter((m) => m.id !== 'emonpay'),
    [resolvedMethods]
  );

  const [selectedMethodId, setSelectedMethodId] = useState<string>(
    () => activeMethods[0]?.id ?? ''
  );
  const [failedLogos, setFailedLogos] = useState<Record<string, boolean>>({});
  const [amountStr, setAmountStr] = useState<string>('500');
  const [senderNumber, setSenderNumber] = useState<string>('');
  const [trxId, setTrxId] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [lastSummary, setLastSummary] =
    useState<DepositSubmissionSummary | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [txFilter, setTxFilter] = useState<'all' | 'credit' | 'debit'>('all');

  const [emonpay, setEmonpay] = useState<EmonPayDepositConfig>(EMONPAY_DEPOSIT_DEFAULTS);
  useEffect(() => subscribeEmonPayDeposit(setEmonpay), []);
  const emonpayActive = isEmonPayFlagEnabled(emonpay.enabled);
  const isEmonPay = emonpayActive && selectedMethodId === 'emonpay';

  useEffect(() => {
    if (isEmonPay) return;
    if (activeMethods.length === 0) {
      if (selectedMethodId !== '') {
        setSelectedMethodId('');
      }
      return;
    }
    const stillActive = activeMethods.some((m) => m.id === selectedMethodId);
    if (!stillActive) {
      setSelectedMethodId(activeMethods[0].id);
    }
  }, [activeMethods, selectedMethodId, isEmonPay]);

  const activeMethod = isEmonPay
    ? null
    : activeMethods.find((m) => m.id === selectedMethodId) ?? activeMethods[0] ?? null;

  const activeChannelType = activeMethod
    ? resolveDepositMethodChannelType(activeMethod)
    : 'mfs';

  const methodMinBdt = isEmonPay
    ? emonpay.minAmount
    : Math.max(1, activeMethod?.minAmount ?? generalSettings?.minWalletDepositBdt ?? 100);
  const methodMaxBdt = Math.max(
    methodMinBdt,
    Math.min(500000, isEmonPay ? emonpay.maxAmount : activeMethod?.maxAmount ?? 50000)
  );
  const emonpayAmountError =
    isEmonPay &&
    (!Number.isInteger(Number(amountStr)) ||
      Number(amountStr) < methodMinBdt ||
      Number(amountStr) > methodMaxBdt)
      ? `${emonpay.displayName} accepts whole amounts from ${formatBdt(methodMinBdt)} to ${formatBdt(methodMaxBdt)}.`
      : null;

  const allTransactions = useMemo(
    () => buildWalletTransactions(orders, deposits, refundRequests),
    [orders, deposits, refundRequests]
  );

  const visibleTransactions = useMemo(
    () =>
      allTransactions.filter((tx) => txFilter === 'all' || tx.type === txFilter),
    [allTransactions, txFilter]
  );

  if (!user) {
    return (
      <section
        aria-label="Account sign in required"
        className="max-w-md mx-auto my-12 p-8 bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl text-center space-y-3 shadow-2xl"
      >
        <div className="w-12 h-12 mx-auto rounded-xl border theme-badge-soft flex items-center justify-center">
          <Lock className="w-6 h-6" aria-hidden="true" />
        </div>
        <h2 className="text-xl font-bold text-white">Sign in required</h2>
        <p className="text-sm text-slate-400">
          Please sign in to access your dashboard. Use your account to add money to your wallet.
        </p>
      </section>
    );
  }

  const handleCopy = async (num: string, id: string) => {
    try {
      await navigator.clipboard.writeText(num.replace(/[-\s]/g, ''));
      setCopiedId(id);
      onToast?.('success', 'Receiving number copied to clipboard.');
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setCopiedId(id);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (isBanned) {
      const msg =
        'Your account is suspended from submitting deposits. Contact Support.';
      setErrorMsg(msg);
      onToast?.('error', msg);
      return;
    }

    if (isEmonPay) {
      const value = Number(amountStr);
      if (emonpayAmountError) {
        setErrorMsg(emonpayAmountError);
        onToast?.('error', emonpayAmountError);
        return;
      }
      setSubmitting(true);
      try {
        const idToken = await user.getIdToken();
        const response = await fetch('/api/emonpay/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
          body: JSON.stringify({ type: 'deposit', amount: value }),
        });
        const data = (await response.json().catch(() => ({}))) as {
          payment_url?: string;
          error?: string;
        };
        if (!response.ok || !data.payment_url) {
          throw new Error(data.error || 'Unable to start JoldiTopUp Automatic Gateway payment.');
        }
        window.location.assign(data.payment_url);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to start JoldiTopUp Automatic Gateway payment.';
        setErrorMsg(msg);
        onToast?.('error', msg);
        setSubmitting(false);
      }
      return;
    }

    if (!activeMethod) {
      const msg = 'No active deposit method is currently available.';
      setErrorMsg(msg);
      onToast?.('error', msg);
      return;
    }

    const amount = Number(amountStr);
    const check = validateDepositInput(
      amount,
      senderNumber,
      trxId,
      methodMinBdt,
      activeChannelType,
      methodMaxBdt
    );
    if (!check.valid) {
      const msg = check.error ?? 'Check deposit details.';
      setErrorMsg(msg);
      onToast?.('error', msg);
      return;
    }

    const selectedMethod = (
      activeMethod.id === 'wallet' ? 'bkash' : activeMethod.id
    ) as Exclude<PaymentMethodId, 'wallet'>;

    setSubmitting(true);
    try {
      const res = await submitWalletDeposit({
        user,
        method: selectedMethod,
        amountBdt: amount,
        senderNumber,
        trxId,
      });

      onDepositCompleted(res.deposit, res.newWalletBalance);

      const summary: DepositSubmissionSummary = {
        depositNumber: res.deposit.depositNumber,
        methodName: activeMethod.name,
        amountBdt: res.deposit.amountBdt,
        senderNumber: res.deposit.senderNumber,
        trxId: res.deposit.trxId,
        status: res.deposit.status,
      };
      setLastSummary(summary);

      const toastMessage = `Deposit ${res.deposit.depositNumber} (${formatBdt(res.deposit.amountBdt)}) submitted for verification.`;
      setSuccessMsg(toastMessage);
      onToast?.('success', toastMessage);

      setSenderNumber('');
      setTrxId('');
    } catch (err) {
      console.error('[WalletView] Deposit submission failed:', err);
      let message =
        err instanceof Error ? err.message : 'Unable to process deposit.';
      if (message.startsWith('{')) {
        try {
          const parsed = JSON.parse(message) as { error?: string };
          if (parsed?.error) {
            message = parsed.error;
          }
        } catch {
          // Keep original message
        }
      }
      setErrorMsg(message);
      onToast?.('error', message);
    } finally {
      setSubmitting(false);
    }
  };

  const renderedInstructions = activeMethod
    ? activeMethod.instructions.trim()
      ? formatCheckoutInstructions(activeMethod.instructions, {
          amount: formatBdt(Number(amountStr) || methodMinBdt),
          method: activeMethod.name,
          number: activeMethod.number,
        })
      : formatCheckoutInstructions(generalSettings?.checkoutInstructions, {
          amount: formatBdt(Number(amountStr) || methodMinBdt),
          method: activeMethod.name,
          number: activeMethod.number,
        })
    : '';

  const filteredPresets = AMOUNT_PRESETS.filter(
    (p) => p >= methodMinBdt && p <= methodMaxBdt
  );

  return (
    <section aria-label="Wallet and Add Money" className="space-y-6">
      {/* Dark Wallet Balance Banner */}
      <div className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative overflow-hidden">
        <div
          aria-hidden="true"
          style={{ backgroundColor: 'color-mix(in srgb, var(--primary-color) 18%, transparent)' }}
          className="pointer-events-none absolute -top-20 -right-20 w-56 h-56 rounded-full blur-3xl"
        />
        <div className="relative z-10">
          <p className="text-xs font-semibold text-[var(--primary-light)] uppercase tracking-wider">
            Joldi Wallet Balance
          </p>
          <p className="mt-1 font-mono-tabular text-3xl sm:text-4xl font-bold text-white">
            {formatBdt(walletBalance)}
          </p>
          <p className="mt-1.5 text-xs text-slate-400">
            Synced to {user.email}
          </p>
        </div>
        <div className="relative z-10 w-12 h-12 rounded-xl border theme-badge-soft flex items-center justify-center shrink-0">
          <Wallet className="w-6 h-6" aria-hidden="true" />
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-7 bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-5 sm:p-6 space-y-5"
        >
          <div className="border-b border-[var(--card-border-dark)] pb-4">
            <h1 className="font-display text-xl font-bold text-white">
              Add Money to Wallet
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              Choose an active deposit method, transfer the exact amount, and submit your TrxID for fast verification.
            </p>
          </div>

          {/* 1. Deposit Methods Grid */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="block text-sm font-semibold text-slate-200">
                1. Choose Deposit Method
              </span>
              {!isLoadingMethods && (
                <span className="text-[11px] font-mono-tabular text-slate-400">
                  {activeMethods.length + (emonpayActive ? 1 : 0)} active
                </span>
              )}
            </div>

            {isLoadingMethods ? (
              <SkeletonDepositMethodGrid count={6} />
            ) : resolvedDepositError && activeMethods.length === 0 && !emonpayActive ? (
              <div
                role="alert"
                data-testid="wallet-deposit-error-banner"
                className="p-4 rounded-xl bg-rose-950/35 border border-rose-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-2.5 text-xs text-rose-200">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{resolvedDepositError}</span>
                </div>
                {handleRetryDepositMethods && (
                  <button
                    type="button"
                    onClick={handleRetryDepositMethods}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Retry</span>
                  </button>
                )}
              </div>
            ) : activeMethods.length === 0 && !emonpayActive ? (
              <div className="p-4 rounded-xl bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] text-xs text-slate-400 flex items-center gap-2.5">
                <Info className="w-4 h-4 text-[var(--primary-light)] shrink-0" aria-hidden="true" />
                <span>
                  No wallet deposit methods are currently active. Please check back shortly or contact support.
                </span>
              </div>
            ) : (
              <div className="space-y-3">
                {resolvedDepositError && activeMethods.length === 0 && (
                  <div
                    role="alert"
                    data-testid="wallet-deposit-error-banner"
                    className="p-3.5 rounded-xl bg-rose-950/35 border border-rose-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5 text-xs text-rose-200">
                      <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{resolvedDepositError}</span>
                    </div>
                    {handleRetryDepositMethods && (
                      <button
                        type="button"
                        onClick={handleRetryDepositMethods}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                      >
                        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Retry</span>
                      </button>
                    )}
                  </div>
                )}
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {emonpayActive && (
                  <button
                    type="button"
                    aria-pressed={isEmonPay}
                    data-testid="deposit-method-card-emonpay"
                    style={{ order: emonpay.order }}
                    onClick={() => {
                      setSelectedMethodId('emonpay');
                      setErrorMsg(null);
                    }}
                    className={`p-4 rounded-xl border text-left transition-all flex flex-col justify-between gap-2 cursor-pointer ${
                      isEmonPay
                        ? 'theme-card-selected ring-2 ring-[var(--primary-color)] text-white'
                        : 'border-[var(--card-border-dark)] bg-[var(--page-bg-dark)] text-slate-200 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {(() => {
                        const displayLogoUrl = brandLogoUrl?.trim() || emonpay.logoUrl;
                        const logoFailed = Boolean(failedLogos['emonpay']);
                        if (displayLogoUrl && !logoFailed) {
                          return (
                            <span className="w-8 h-8 rounded-lg bg-[var(--card-bg-dark)] border border-slate-700 overflow-hidden inline-flex items-center justify-center shrink-0 p-1">
                              <img
                                src={displayLogoUrl}
                                alt=""
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-contain"
                                onError={() =>
                                  setFailedLogos((prev) => ({ ...prev, emonpay: true }))
                                }
                              />
                            </span>
                          );
                        }
                        return (
                          <span className="w-8 h-8 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-cyan-300 inline-flex items-center justify-center shrink-0">
                            <Zap className="w-4 h-4" aria-hidden="true" />
                          </span>
                        );
                      })()}
                      <span className="text-xs sm:text-sm font-semibold text-white truncate">
                        {emonpay.displayName}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 line-clamp-2 leading-snug">
                      {emonpay.shortDescription}
                    </p>
                    <p className="text-[11px] font-mono-tabular text-slate-400">
                      {formatBdt(emonpay.minAmount)} – {formatBdt(emonpay.maxAmount)}
                    </p>
                  </button>
                )}
                {activeMethods.map((method) => {
                  const selected = activeMethod?.id === method.id;
                  const showLogoImg =
                    Boolean(method.logoUrl) && !failedLogos[method.id];
                  const style = getMethodVisualStyle(method.type);

                  return (
                    <button
                      key={method.id}
                      type="button"
                      aria-pressed={selected}
                      data-testid={`deposit-method-card-${method.id}`}
                      style={{ order: Number.isFinite(method.order) ? method.order : 999 }}
                      onClick={() => {
                        setSelectedMethodId(method.id);
                        setErrorMsg(null);
                      }}
                      className={`p-4 rounded-xl border text-left transition-all flex flex-col justify-between gap-2 cursor-pointer ${
                        selected
                          ? 'theme-card-selected ring-2 ring-[var(--primary-color)] text-white'
                          : 'border-[var(--card-border-dark)] bg-[var(--page-bg-dark)] text-slate-200 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {showLogoImg ? (
                          <span className="w-8 h-8 rounded-lg bg-[var(--card-bg-dark)] border border-slate-700 overflow-hidden inline-flex items-center justify-center shrink-0 p-1">
                            <img
                              src={method.logoUrl}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-contain"
                              onError={() =>
                                setFailedLogos((prev) => ({
                                  ...prev,
                                  [method.id]: true,
                                }))
                              }
                            />
                          </span>
                        ) : (
                          <span
                            className={`w-8 h-8 rounded-lg border text-[11px] font-bold inline-flex items-center justify-center shrink-0 ${style.bgClass}`}
                            aria-hidden="true"
                          >
                            {method.type.toLowerCase().includes('bank') ? (
                              <Building2 className="w-4 h-4" />
                            ) : method.type.toLowerCase().includes('qr') ? (
                              <QrCode className="w-4 h-4" />
                            ) : (
                              style.badge
                            )}
                          </span>
                        )}
                        <span className="text-xs sm:text-sm font-semibold text-white truncate">
                          {method.name}
                        </span>
                      </div>

                      <p className="text-xs text-slate-400 line-clamp-2 break-words leading-snug">
                        {method.shortDescription || method.accountName || method.type}
                      </p>
                    </button>
                  );
                })}
              </div>
              </div>
            )}
          </div>

          {/* 2. Selected Method Receiving Details */}
          {activeMethod && (
            <div
              data-testid="selected-deposit-method-details"
              className="p-4 sm:p-5 rounded-xl bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <p className="text-xs font-medium text-slate-400">
                    {activeMethod.name}
                    {activeMethod.accountName ? ` · ${activeMethod.accountName}` : ''}
                  </p>
                  <p className="font-mono-tabular text-base sm:text-lg font-bold text-white break-all">
                    {activeMethod.number}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(activeMethod.number, activeMethod.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[var(--card-bg-dark)] border border-slate-700 hover:border-[var(--primary-border)] hover:bg-slate-800 rounded-lg text-xs font-semibold text-slate-100 cursor-pointer shrink-0 transition-colors"
                >
                  {copiedId === activeMethod.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                      <span className="text-emerald-300">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[var(--primary-light)]" aria-hidden="true" />
                      <span>Copy Number</span>
                    </>
                  )}
                </button>
              </div>

              {renderedInstructions && (
                <p className="text-xs text-slate-300 leading-relaxed border-t border-slate-800/80 pt-2.5">
                  {renderedInstructions}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono-tabular text-slate-400 border-t border-slate-800/80 pt-2.5">
                <span>
                  Min:{' '}
                  <strong className="text-slate-200">{formatBdt(methodMinBdt)}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Max:{' '}
                  <strong className="text-slate-200">{formatBdt(methodMaxBdt)}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Channel: <strong className="text-[var(--primary-light)]">{activeMethod.type}</strong>
                </span>
              </div>
            </div>
          )}

          {/* 3. Amount Field */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <label
                htmlFor="deposit-amount-input"
                className="block text-sm font-semibold text-slate-200"
              >
                2. Deposit Amount (BDT)
              </label>
              <span className="font-mono-tabular text-xs font-medium text-slate-400">
                {formatBdt(methodMinBdt)} – {formatBdt(methodMaxBdt)}
              </span>
            </div>

            {filteredPresets.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-3">
                {filteredPresets.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAmountStr(String(preset))}
                    className={`px-3 py-1.5 rounded-lg text-xs font-mono-tabular font-semibold border cursor-pointer transition-colors ${
                      Number(amountStr) === preset
                        ? 'bg-[var(--primary-color)] text-[var(--primary-on)] border-[var(--primary-border)]'
                        : 'bg-[var(--page-bg-dark)] text-slate-300 border-[var(--card-border-dark)] hover:border-slate-700'
                    }`}
                  >
                    {formatBdt(preset)}
                  </button>
                ))}
              </div>
            )}

            <input
              id="deposit-amount-input"
              type="number"
              min={methodMinBdt}
              max={methodMaxBdt}
              step="1"
              required
              disabled={submitting || (!activeMethod && !isEmonPay)}
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-mono-tabular bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] disabled:opacity-60"
            />
            {emonpayAmountError && (
              <p role="alert" className="mt-1.5 text-xs text-rose-300">{emonpayAmountError}</p>
            )}
          </div>

          {/* 4. Sender Number & TrxID (manual methods only) */}
          {!isEmonPay && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="deposit-sender-input"
                className="block text-sm font-semibold text-slate-200 mb-1.5"
              >
                {activeChannelType === 'bank' ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Landmark className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                    <span>Sender Account / Mobile</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5">
                    <Smartphone className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                    <span>Sender Number (11-digit BD)</span>
                  </span>
                )}
              </label>
              <input
                id="deposit-sender-input"
                type="tel"
                required
                disabled={submitting || !activeMethod}
                value={senderNumber}
                onChange={(e) => setSenderNumber(e.target.value)}
                placeholder={
                  activeChannelType === 'bank'
                    ? 'Account or 017XXXXXXXX'
                    : '017XXXXXXXX'
                }
                className="w-full px-3.5 py-2.5 text-sm font-mono-tabular bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] disabled:opacity-60"
              />
            </div>

            <div>
              <label
                htmlFor="deposit-trx-input"
                className="block text-sm font-semibold text-slate-200 mb-1.5"
              >
                Transaction ID (TrxID)
              </label>
              <input
                id="deposit-trx-input"
                type="text"
                required
                disabled={submitting || !activeMethod}
                value={trxId}
                onChange={(e) => setTrxId(e.target.value)}
                placeholder="e.g. BK92K10A"
                className="w-full px-3.5 py-2.5 text-sm font-mono-tabular bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] disabled:opacity-60"
              />
            </div>
          </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-950/70 border border-rose-500/40 text-xs font-medium text-rose-200"
            >
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="p-3 rounded-xl bg-emerald-950/70 border border-emerald-500/40 text-xs font-medium text-emerald-200 flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" aria-hidden="true" />
              <span>{successMsg}</span>
            </div>
          )}

          {lastSummary && (
            <div
              data-testid="deposit-submission-summary"
              className="p-4 rounded-xl bg-[var(--page-bg-dark)] border border-[var(--primary-border)] space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2 border-b border-[var(--card-border-dark)] pb-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                  <Receipt className="w-4 h-4 text-[var(--primary-light)]" aria-hidden="true" />
                  <span>Deposit Summary</span>
                </span>
                <span className="font-mono-tabular text-xs font-bold text-amber-300">
                  {lastSummary.status}
                </span>
              </div>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                <div>
                  <dt className="text-slate-400">Deposit No.</dt>
                  <dd className="font-mono-tabular font-semibold text-white">
                    {lastSummary.depositNumber}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400">Amount</dt>
                  <dd className="font-mono-tabular font-semibold text-emerald-300">
                    {formatBdt(lastSummary.amountBdt)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400">Method</dt>
                  <dd className="font-medium text-slate-200">
                    {lastSummary.methodName}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400">Sender</dt>
                  <dd className="font-mono-tabular text-slate-200">
                    {lastSummary.senderNumber}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-slate-400">Transaction ID</dt>
                  <dd className="font-mono-tabular font-semibold text-slate-100">
                    {lastSummary.trxId}
                  </dd>
                </div>
              </dl>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || isBanned || isLoadingMethods || (!activeMethod && !isEmonPay)}
            className="w-full py-3 px-4 theme-btn-primary disabled:opacity-60 disabled:cursor-not-allowed text-sm font-semibold rounded-xl transition-colors cursor-pointer"
          >
            {isEmonPay
              ? submitting ? 'Redirecting...' : 'Add Money'
              : submitting ? 'Submitting Deposit...' : 'Submit Deposit'}
          </button>
        </form>

        {/* Transaction History Panel */}
        <div className="xl:col-span-5 bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-white">
              Transaction History
            </h2>
            <div
              role="tablist"
              aria-label="Filter wallet transactions"
              className="inline-flex items-center gap-1 p-1 bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] rounded-lg"
            >
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'credit', label: 'Credits' },
                  { id: 'debit', label: 'Orders' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={txFilter === tab.id}
                  onClick={() => setTxFilter(tab.id)}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                    txFilter === tab.id
                      ? 'bg-[var(--primary-color)] text-[var(--primary-on)]'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {visibleTransactions.length === 0 ? (
            <p className="text-sm text-slate-400 py-2">
              No wallet transactions yet. Submit a deposit using any active payment method to fund instant checkouts.
            </p>
          ) : (
            <ul className="divide-y divide-slate-800">
              {visibleTransactions.map((tx) => {
                const isCredit = tx.type === 'credit';
                return (
                  <li
                    key={tx.id}
                    className="py-3 flex items-start justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                          isCredit
                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                            : 'bg-slate-800 text-slate-300 border border-slate-700'
                        }`}
                        aria-hidden="true"
                      >
                        {isCredit ? (
                          <ArrowDownLeft className="w-4 h-4" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-100 leading-snug">
                          {tx.title}
                        </p>
                        <p className="text-xs font-mono-tabular text-slate-400 break-words mt-0.5">
                          #{tx.referenceNumber} · {tx.subtitle}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p
                        className={`font-mono-tabular text-sm font-bold ${
                          isCredit ? 'text-emerald-300' : 'text-slate-100'
                        }`}
                      >
                        {isCredit ? '+' : '-'}
                        {formatBdt(tx.amountBdt)}
                      </p>
                      <p className="text-[11px] font-medium text-slate-400">
                        {tx.status}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
