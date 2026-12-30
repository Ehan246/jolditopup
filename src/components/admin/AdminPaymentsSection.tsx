import { useMemo, useState } from 'react';
import { CheckCircle2, Loader2, Search, X, XCircle } from 'lucide-react';
import type {
  DepositRecord,
  OrderRecord,
  PaymentMethodConfig,
} from '../../types/store';
import { isManualPaymentOrder } from '../../utils/adminLogic';
import { formatPaymentMethodLabel } from '../../utils/checkoutLogic';
import { formatBdt } from '../../utils/orderLogic';
import { SkeletonRow } from '../Skeletons';

interface AdminPaymentsSectionProps {
  orders: OrderRecord[];
  deposits: DepositRecord[];
  paymentMethods?: PaymentMethodConfig[];
  loading?: boolean;
  onApproveOrderPayment: (orderId: string) => Promise<void>;
  onRejectOrderPayment: (orderId: string) => Promise<void>;
  onVerifyDeposit: (
    deposit: DepositRecord,
    nextStatus: 'Completed' | 'Rejected'
  ) => Promise<void>;
  onNotifyToast?: (message: string) => void;
}

type PaymentQueueFilter = 'pending' | 'orders' | 'deposits' | 'all';

interface UnifiedPaymentItem {
  key: string;
  kind: 'order' | 'deposit';
  refNumber: string;
  userName: string;
  userEmail: string;
  method: string;
  senderNumber: string;
  trxId: string;
  amountBdt: number;
  targetSummary: string;
  status: string;
  isPending: boolean;
  createdAtMs: number;
  rawOrder?: OrderRecord;
  rawDeposit?: DepositRecord;
}

export function AdminPaymentsSection({
  orders,
  deposits,
  paymentMethods,
  loading = false,
  onApproveOrderPayment,
  onRejectOrderPayment,
  onVerifyDeposit,
  onNotifyToast,
}: AdminPaymentsSectionProps) {
  const [filter, setFilter] = useState<PaymentQueueFilter>('pending');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const items = useMemo<UnifiedPaymentItem[]>(() => {
    const orderPayments: UnifiedPaymentItem[] = orders
      .filter((o) => isManualPaymentOrder(o))
      .map((o) => ({
        key: `ord_${o.id}`,
        kind: 'order',
        refNumber: o.orderNumber,
        userName: o.customerName,
        userEmail: o.userEmail || o.userId,
        method: o.paymentMethod,
        senderNumber: o.senderNumber,
        trxId: o.trxId,
        amountBdt: o.amountBdt,
        targetSummary: `${o.productTitle} · UID ${o.playerUid}`,
        status: o.status,
        isPending: o.status === 'Pending',
        createdAtMs: o.createdAtMs,
        rawOrder: o,
      }));

    const walletDeposits: UnifiedPaymentItem[] = deposits.map((d) => ({
      key: `dep_${d.id}`,
      kind: 'deposit',
      refNumber: d.depositNumber,
      userName: d.userName || 'Registered User',
      userEmail: d.userEmail || d.userId,
      method: d.method,
      senderNumber: d.senderNumber,
      trxId: d.trxId,
      amountBdt: d.amountBdt,
      targetSummary: 'Wallet Add Money Credit',
      status: d.status,
      isPending: d.status === 'Pending',
      createdAtMs: d.createdAtMs,
      rawDeposit: d,
    }));

    return [...orderPayments, ...walletDeposits].sort(
      (a, b) => b.createdAtMs - a.createdAtMs
    );
  }, [orders, deposits]);

  const pendingCount = useMemo(
    () => items.filter((item) => item.isPending).length,
    [items]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === 'pending' && !item.isPending) return false;
      if (filter === 'orders' && item.kind !== 'order') return false;
      if (filter === 'deposits' && item.kind !== 'deposit') return false;
      if (!q) return true;
      return (
        item.refNumber.toLowerCase().includes(q) ||
        item.trxId.toLowerCase().includes(q) ||
        item.senderNumber.toLowerCase().includes(q) ||
        item.userEmail.toLowerCase().includes(q) ||
        item.userName.toLowerCase().includes(q)
      );
    });
  }, [items, filter, searchQuery]);

  const handleAction = async (
    item: UnifiedPaymentItem,
    decision: 'approve' | 'reject'
  ) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyKey(item.key);
    try {
      if (item.kind === 'order' && item.rawOrder) {
        if (decision === 'approve') {
          await onApproveOrderPayment(item.rawOrder.id);
          const msg = `Approved payment for Order #${item.refNumber} and marked Paid.`;
          setSuccessMsg(msg);
          onNotifyToast?.(msg);
        } else {
          await onRejectOrderPayment(item.rawOrder.id);
          const msg = `Rejected payment for Order #${item.refNumber} and marked Cancelled.`;
          setSuccessMsg(msg);
          onNotifyToast?.(msg);
        }
      } else if (item.kind === 'deposit' && item.rawDeposit) {
        if (decision === 'approve') {
          await onVerifyDeposit(item.rawDeposit, 'Completed');
          const msg = `Approved deposit #${item.refNumber} and credited ${formatBdt(
            item.amountBdt
          )} to wallet.`;
          setSuccessMsg(msg);
          onNotifyToast?.(msg);
        } else {
          await onVerifyDeposit(item.rawDeposit, 'Rejected');
          const msg = `Rejected deposit #${item.refNumber}.`;
          setSuccessMsg(msg);
          onNotifyToast?.(msg);
        }
      }
    } catch (err) {
      const errText =
        err instanceof Error ? err.message : 'Unable to process payment decision.';
      setErrorMsg(errText);
      onNotifyToast?.(errText);
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <section aria-label="Payment and Transaction Verification" className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Payments
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Review pending manual orders and wallet deposits with paymentMethod, senderNumber, and TrxID, then Approve (Paid) or Reject (Cancelled).
          </p>
        </div>

        <div className="relative w-full md:w-72 shrink-0">
          <label htmlFor="admin-payments-search" className="sr-only">
            Search payments by TrxID, Sender Number, or Email
          </label>
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="admin-payments-search"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search TrxID, Sender, or Email..."
            className="w-full pl-9 pr-8 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear payment search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Filter payment queue"
        className="flex flex-wrap items-center gap-1.5"
      >
        {(
          [
            { id: 'pending', label: `Pending Verification (${pendingCount})` },
            { id: 'orders', label: 'MFS Orders' },
            { id: 'deposits', label: 'Wallet Deposits' },
            { id: 'all', label: 'All Manual Payments' },
          ] as const
        ).map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--primary-color)] text-white border-[var(--primary-color)]'
                  : 'bg-[var(--card-bg)] text-slate-700 border-[var(--card-border)] hover:bg-[var(--surface-subtle)]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700"
        >
          {errorMsg}
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800"
        >
          {successMsg}
        </div>
      )}

      {loading && items.length === 0 ? (
        <div role="status" aria-live="polite" aria-busy="true" className="space-y-4">
          <span className="sr-only">Loading payment verification queue...</span>
          <div className="lg:hidden space-y-3">
            {Array.from({ length: 4 }).map((_, idx) => (
              <SkeletonRow key={idx} variant="order-card" />
            ))}
          </div>
          <div className="hidden lg:block bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[var(--surface-subtle)] border-b border-[var(--card-border)] text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    <th className="py-3 px-3.5">Ref &amp; Type</th>
                    <th className="py-3 px-3.5">User &amp; Target</th>
                    <th className="py-3 px-3.5">Payment Method</th>
                    <th className="py-3 px-3.5">Sender Number</th>
                    <th className="py-3 px-3.5">TrxID</th>
                    <th className="py-3 px-3.5 text-right">Amount</th>
                    <th className="py-3 px-3.5">Status</th>
                    <th className="py-3 px-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {Array.from({ length: 5 }).map((_, idx) => (
                    <SkeletonRow key={idx} variant="table" columns={8} />
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl p-10 text-center text-sm text-slate-500">
          {filter === 'pending'
            ? 'No pending manual payments waiting for verification.'
            : 'No manual payment submissions match your search.'}
        </div>
      ) : (
        <>
          {/* Mobile Cards */}
          <div className="lg:hidden space-y-3">
            {filtered.map((item) => (
              <article
                key={item.key}
                className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono-tabular text-xs font-bold text-slate-500">
                      #{item.refNumber} ·{' '}
                      {item.kind === 'deposit' ? 'Wallet Deposit' : 'Top-Up Order'}
                    </p>
                    <p className="font-semibold text-sm text-slate-900 mt-0.5">
                      {item.userName}
                    </p>
                    <p className="text-xs text-slate-500">{item.userEmail}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono-tabular text-sm font-bold text-[var(--primary-text)]">
                      {formatBdt(item.amountBdt)}
                    </p>
                    <p className="text-xs font-semibold text-slate-700">
                      {item.status}
                    </p>
                  </div>
                </div>

                <div className="text-xs bg-[var(--surface-subtle)] border border-slate-100 rounded-lg p-2.5 space-y-1">
                  <p className="font-semibold text-slate-800">
                    Method: {formatPaymentMethodLabel(item.method, paymentMethods)}
                  </p>
                  <p className="font-mono-tabular text-slate-700">
                    Sender Number: <span className="font-semibold">{item.senderNumber || '—'}</span>
                  </p>
                  <p className="font-mono-tabular text-[var(--primary-text)]">
                    TrxID: <span className="font-semibold">{item.trxId || '—'}</span>
                  </p>
                  <p className="text-slate-600">{item.targetSummary}</p>
                </div>

                {item.isPending && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={busyKey === item.key}
                      onClick={() => void handleAction(item, 'approve')}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      {busyKey === item.key ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>Approve</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyKey === item.key}
                      onClick={() => void handleAction(item, 'reject')}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 bg-rose-50 hover:bg-rose-100 disabled:opacity-60 text-rose-700 border border-rose-200 text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Reject</span>
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>

          {/* Desktop Table */}
          <div className="hidden lg:block bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table
                data-testid="admin-payments-table"
                className="w-full text-left border-collapse"
              >
                <thead>
                  <tr className="bg-[var(--surface-subtle)] border-b border-[var(--card-border)] text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    <th className="py-3 px-3.5">Ref &amp; Type</th>
                    <th className="py-3 px-3.5">User &amp; Target</th>
                    <th className="py-3 px-3.5">Payment Method</th>
                    <th className="py-3 px-3.5">Sender Number</th>
                    <th className="py-3 px-3.5">TrxID</th>
                    <th className="py-3 px-3.5 text-right">Amount</th>
                    <th className="py-3 px-3.5">Status</th>
                    <th className="py-3 px-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filtered.map((item) => (
                    <tr key={item.key} className="hover:bg-[var(--surface-subtle)]/70">
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        <p className="font-mono-tabular font-bold text-slate-900">
                          #{item.refNumber}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {item.kind === 'deposit' ? 'Wallet Deposit' : 'Order Payment'}
                        </p>
                      </td>
                      <td className="py-3 px-3.5 max-w-[200px]">
                        <p className="font-semibold text-slate-900 truncate">
                          {item.userName}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {item.targetSummary}
                        </p>
                      </td>
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-[var(--card-border)] font-semibold text-slate-800">
                          {formatPaymentMethodLabel(item.method, paymentMethods)}
                        </span>
                      </td>
                      <td className="py-3 px-3.5 font-mono-tabular text-slate-700 whitespace-nowrap">
                        {item.senderNumber || '—'}
                      </td>
                      <td className="py-3 px-3.5 font-mono-tabular font-semibold text-[var(--primary-text)] whitespace-nowrap">
                        {item.trxId || '—'}
                      </td>
                      <td className="py-3 px-3.5 font-mono-tabular font-bold text-slate-900 text-right whitespace-nowrap">
                        {formatBdt(item.amountBdt)}
                      </td>
                      <td className="py-3 px-3.5 font-semibold whitespace-nowrap">
                        <span
                          className={
                            item.status === 'Completed'
                              ? 'text-emerald-700'
                              : item.status === 'Paid'
                                ? 'text-cyan-700'
                                : item.status === 'Processing'
                                  ? 'text-indigo-700'
                                  : item.status === 'Rejected' ||
                                      item.status === 'Cancelled'
                                    ? 'text-rose-600'
                                    : 'text-amber-700'
                          }
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="py-3 px-3.5 text-right whitespace-nowrap">
                        {item.isPending ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyKey === item.key}
                              data-testid={`approve-${item.key}`}
                              onClick={() => void handleAction(item, 'approve')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg cursor-pointer disabled:opacity-60"
                            >
                              {busyKey === item.key ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                              ) : (
                                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyKey === item.key}
                              data-testid={`reject-${item.key}`}
                              onClick={() => void handleAction(item, 'reject')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[var(--card-bg)] border border-rose-200 hover:bg-rose-50 text-rose-700 font-semibold rounded-lg cursor-pointer disabled:opacity-60"
                            >
                              <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Reject</span>
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            Reviewed
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
