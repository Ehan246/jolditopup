import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Lock,
  Receipt,
  RotateCcw,
  Search,
  ShoppingBag,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { submitRefundRequest } from '../services/storeService';
import type {
  OrderRecord,
  OrderStatus,
  PaymentMethodConfig,
  RefundRequest,
  RefundStatus,
} from '../types/store';
import { formatPaymentMethodLabel } from '../utils/checkoutLogic';
import {
  canRequestRefund,
  filterOrdersBySearch,
  validateRefundReason,
} from '../utils/dashboardLogic';
import { formatBdt } from '../utils/orderLogic';
import { SkeletonRow } from './Skeletons';

interface MyOrdersViewProps {
  user: User | null;
  orders: OrderRecord[];
  refundRequests: RefundRequest[];
  paymentMethods?: PaymentMethodConfig[];
  isBanned?: boolean;
  loading: boolean;
  isSignedIn?: boolean;
  onBrowseStore: () => void;
  onRefundRequested: (refund: RefundRequest) => void;
}

const QUICK_REFUND_REASONS = [
  'Top-up not received yet',
  'Order delayed too long',
  'Wrong package or payment issue',
];

export function MyOrdersView({
  user,
  orders,
  refundRequests,
  paymentMethods,
  isBanned = false,
  loading,
  onBrowseStore,
  onRefundRequested,
}: MyOrdersViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [refundTargetOrder, setRefundTargetOrder] =
    useState<OrderRecord | null>(null);
  const [refundReason, setRefundReason] = useState<string>('');
  const [refundSubmitting, setRefundSubmitting] = useState<boolean>(false);
  const [refundError, setRefundError] = useState<string | null>(null);
  const [refundSuccessMsg, setRefundSuccessMsg] = useState<string | null>(null);

  const refundByOrderId = useMemo(() => {
    const map = new Map<string, RefundRequest>();
    for (const req of refundRequests) {
      map.set(req.orderId, req);
    }
    return map;
  }, [refundRequests]);

  const filtered = useMemo(
    () => filterOrdersBySearch(orders, statusFilter, searchQuery),
    [orders, statusFilter, searchQuery]
  );

  if (!user) {
    return (
      <section
        aria-label="Account sign in required"
        className="max-w-md mx-auto my-12 p-8 bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl text-center space-y-3 shadow-xl"
      >
        <div className="w-12 h-12 mx-auto rounded-full theme-badge-soft border flex items-center justify-center">
          <Lock className="w-6 h-6" aria-hidden="true" />
        </div>
        <h2 className="text-xl font-bold text-white">Sign in required</h2>
        <p className="text-sm text-slate-400">
          Please sign in to access your dashboard.
        </p>
      </section>
    );
  }

  const filterTabs: { id: 'all' | OrderStatus; label: string }[] = [
    { id: 'all', label: 'All Orders' },
    { id: 'Completed', label: 'Completed' },
    { id: 'Paid', label: 'Paid' },
    { id: 'Processing', label: 'Processing' },
    { id: 'Pending', label: 'Pending' },
    { id: 'Failed', label: 'Failed' },
    { id: 'Cancelled', label: 'Cancelled' },
  ];

  const getStatusClass = (status: OrderStatus) =>
    status === 'Completed'
      ? 'text-emerald-300'
      : status === 'Paid'
        ? 'text-cyan-300'
        : status === 'Processing'
          ? 'text-amber-300'
          : status === 'Failed' || status === 'Cancelled'
            ? 'text-rose-300'
            : 'text-slate-300';

  const getRefundBadge = (status: RefundStatus) => {
    if (status === 'Approved') {
      return {
        label: 'Refunded to Wallet',
        cls: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/35',
      };
    }
    if (status === 'Rejected') {
      return {
        label: 'Refund Rejected',
        cls: 'text-rose-300 bg-rose-500/15 border-rose-500/35',
      };
    }
    return {
      label: 'Refund Pending',
      cls: 'text-amber-300 bg-amber-500/15 border-amber-500/35',
    };
  };

  const openRefundModal = (ord: OrderRecord) => {
    setSelectedOrder(null);
    setRefundTargetOrder(ord);
    setRefundReason('');
    setRefundError(null);
  };

  const handleSubmitRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundTargetOrder) return;
    setRefundError(null);

    if (isBanned) {
      setRefundError(
        'Your account is suspended from submitting refund requests. Contact Support.'
      );
      return;
    }

    const check = validateRefundReason(refundReason);
    if (!check.valid) {
      setRefundError(check.error ?? 'Please enter a valid refund reason.');
      return;
    }

    setRefundSubmitting(true);
    try {
      const created = await submitRefundRequest({
        user,
        order: refundTargetOrder,
        reason: refundReason,
      });
      onRefundRequested(created);
      setRefundSuccessMsg(
        `Refund request #${created.requestNumber} (${formatBdt(
          created.amountBdt
        )}) submitted for Order #${created.orderNumber}.`
      );
      setRefundTargetOrder(null);
      setRefundReason('');
    } catch (err) {
      setRefundError(
        err instanceof Error ? err.message : 'Unable to submit refund request.'
      );
    } finally {
      setRefundSubmitting(false);
    }
  };

  return (
    <section aria-label="My Orders" className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            My Orders
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Order history synced to your account with Player ID, live status, and refund requests.
          </p>
        </div>

        <div className="relative w-full sm:w-64 shrink-0">
          <label htmlFor="orders-search-input" className="sr-only">
            Search orders by Order ID or Player ID
          </label>
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="orders-search-input"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Order # or Player ID"
            className="w-full pl-9 pr-8 py-2 text-sm bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] text-white placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear order search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Filter orders by status"
        className="inline-flex flex-wrap items-center gap-1 p-1 bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] rounded-xl"
      >
        {filterTabs.map((tab) => {
          const active = statusFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--primary-color)] text-white shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-[var(--surface-subtle-dark)]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {refundSuccessMsg && (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-xs font-medium text-emerald-200 flex items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-300" aria-hidden="true" />
            <span>{refundSuccessMsg}</span>
          </span>
          <button
            type="button"
            onClick={() => setRefundSuccessMsg(null)}
            aria-label="Dismiss refund notice"
            className="text-emerald-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {loading ? (
        <div role="status" aria-live="polite" aria-busy="true" className="space-y-4">
          <span className="sr-only">Loading your order history...</span>
          <div className="md:hidden space-y-3">
            {Array.from({ length: 4 }).map((_, idx) => (
              <SkeletonRow key={idx} variant="order-card" />
            ))}
          </div>
          <div className="hidden md:block bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--card-border-dark)] bg-[var(--page-bg-dark)] text-xs font-semibold text-slate-400">
                    <th className="py-3.5 px-4">Order ID</th>
                    <th className="py-3.5 px-4">Service &amp; Package</th>
                    <th className="py-3.5 px-4">Player ID Used</th>
                    <th className="py-3.5 px-4">Payment</th>
                    <th className="py-3.5 px-4 text-right">Amount</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {Array.from({ length: 5 }).map((_, idx) => (
                    <SkeletonRow key={idx} variant="table" columns={7} />
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-10 text-center">
          <div className="w-12 h-12 rounded-xl theme-badge-soft border flex items-center justify-center mx-auto">
            <ShoppingBag className="w-6 h-6" aria-hidden="true" />
          </div>
          <h2 className="mt-4 font-display text-lg font-bold text-white">
            No orders found
          </h2>
          <p className="mt-1 text-sm text-slate-400 max-w-sm mx-auto">
            {orders.length === 0
              ? 'You have not placed a top-up order yet. Pick a game or subscription to get started.'
              : 'No orders match your current status filter or search query.'}
          </p>
          <button
            type="button"
            onClick={
              orders.length === 0
                ? onBrowseStore
                : () => {
                    setStatusFilter('all');
                    setSearchQuery('');
                  }
            }
            className="mt-5 px-5 py-2.5 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
          >
            {orders.length === 0 ? 'Browse Top-Ups' : 'Reset Filters'}
          </button>
        </div>
      ) : (
        <>
          {/* Mobile Card List */}
          <div className="md:hidden space-y-3">
            {filtered.map((ord) => {
              const existingRefund = refundByOrderId.get(ord.id);
              const eligible = canRequestRefund(ord, existingRefund);
              const badge = existingRefund
                ? getRefundBadge(existingRefund.status)
                : null;

              return (
                <div
                  key={ord.id}
                  className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-mono-tabular text-xs font-bold text-slate-400">
                        #{ord.orderNumber}
                      </p>
                      <p className="font-semibold text-sm text-white mt-0.5">
                        {ord.productTitle}
                      </p>
                      <p className="text-xs text-slate-400">{ord.packageLabel}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono-tabular text-sm font-bold text-white">
                        {formatBdt(ord.amountBdt)}
                      </p>
                      <p className={`text-xs font-semibold ${getStatusClass(ord.status)}`}>
                        {ord.status}
                      </p>
                    </div>
                  </div>

                  <div className="text-xs min-w-0">
                    <span className="text-slate-400">Player ID: </span>
                    <span className="font-mono-tabular font-semibold text-slate-200 break-all">
                      {ord.playerUid}
                      {ord.zoneId ? ` (${ord.zoneId})` : ''}
                    </span>
                  </div>

                  <div className="pt-2.5 border-t border-[var(--card-border-dark)]/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setSelectedOrder(ord)}
                      aria-label={`View receipt for order ${ord.orderNumber}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary-accent-light)] hover:text-white shrink-0 cursor-pointer"
                    >
                      <Receipt className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Receipt</span>
                    </button>

                    {badge ? (
                      <span
                        className={`inline-flex items-center px-2 py-1 rounded-md border text-[11px] font-semibold ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    ) : eligible ? (
                      <button
                        type="button"
                        disabled={isBanned}
                        onClick={() => openRefundModal(ord)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--card-border-dark)] hover:border-amber-400/60 hover:bg-amber-500/15 text-xs font-semibold text-slate-200 hover:text-amber-200 disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Request Refund</span>
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--card-border-dark)] bg-[var(--page-bg-dark)]/80 text-xs font-semibold text-slate-400">
                    <th className="py-3.5 px-4">Order ID</th>
                    <th className="py-3.5 px-4">Service &amp; Package</th>
                    <th className="py-3.5 px-4">Player ID Used</th>
                    <th className="py-3.5 px-4">Payment</th>
                    <th className="py-3.5 px-4 text-right">Amount</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--card-border-dark)]/60 text-sm">
                  {filtered.map((ord) => {
                    const existingRefund = refundByOrderId.get(ord.id);
                    const eligible = canRequestRefund(ord, existingRefund);
                    const badge = existingRefund
                      ? getRefundBadge(existingRefund.status)
                      : null;

                    return (
                      <tr key={ord.id} className="hover:bg-[var(--surface-subtle-dark)]/60 transition-colors">
                        <td className="py-3.5 px-4 font-mono-tabular font-semibold text-white whitespace-nowrap">
                          #{ord.orderNumber}
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-semibold text-white">
                            {ord.productTitle}
                          </p>
                          <p className="text-xs text-slate-400">
                            {ord.packageLabel}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 font-mono-tabular text-xs font-medium text-slate-200 whitespace-nowrap">
                          {ord.playerUid}
                          {ord.zoneId ? ` (${ord.zoneId})` : ''}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-medium text-slate-300 whitespace-nowrap">
                          {formatPaymentMethodLabel(ord.paymentMethod, paymentMethods)}
                        </td>
                        <td className="py-3.5 px-4 font-mono-tabular font-bold text-white text-right whitespace-nowrap">
                          {formatBdt(ord.amountBdt)}
                        </td>
                        <td
                          className={`py-3.5 px-4 text-xs font-semibold whitespace-nowrap ${getStatusClass(
                            ord.status
                          )}`}
                        >
                          {ord.status}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-2">
                            {badge ? (
                              <span
                                className={`inline-flex items-center px-2 py-1 rounded-md border text-[11px] font-semibold ${badge.cls}`}
                              >
                                {badge.label}
                              </span>
                            ) : eligible ? (
                              <button
                                type="button"
                                disabled={isBanned}
                                onClick={() => openRefundModal(ord)}
                                aria-label={`Request refund for order ${ord.orderNumber}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--card-border-dark)] hover:border-amber-400/60 hover:bg-amber-500/15 text-xs font-semibold text-slate-200 hover:text-amber-200 disabled:opacity-50 transition-colors cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Request Refund</span>
                              </button>
                            ) : null}

                            <button
                              type="button"
                              onClick={() => setSelectedOrder(ord)}
                              aria-label={`View receipt for order ${ord.orderNumber}`}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary-accent-light)] hover:text-white cursor-pointer"
                            >
                              <Receipt className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Receipt</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Receipt Modal */}
      {selectedOrder && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="receipt-modal-title"
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-modal-dark rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-slate-400">
                  JoldiTopUp Official Receipt
                </p>
                <h2
                  id="receipt-modal-title"
                  className="font-display text-xl font-bold text-white mt-0.5"
                >
                  Order #{selectedOrder.orderNumber}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                aria-label="Close receipt"
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-[var(--surface-subtle-dark)] cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <dl className="mt-5 divide-y divide-[var(--card-border-dark)]/60 text-sm border-t border-b border-[var(--card-border-dark)]">
              <div className="py-2.5 flex justify-between gap-3">
                <dt className="text-slate-400">Service</dt>
                <dd className="font-semibold text-white text-right">
                  {selectedOrder.productTitle}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-3">
                <dt className="text-slate-400">Package</dt>
                <dd className="font-medium text-slate-200 text-right">
                  {selectedOrder.packageLabel}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-3">
                <dt className="text-slate-400">Player ID Used</dt>
                <dd className="font-mono-tabular text-slate-200 text-right">
                  {selectedOrder.playerUid}
                  {selectedOrder.zoneId ? ` (${selectedOrder.zoneId})` : ''}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-3">
                <dt className="text-slate-400">Payment</dt>
                <dd className="font-medium text-slate-200 text-right">
                  {formatPaymentMethodLabel(selectedOrder.paymentMethod, paymentMethods)}
                  {selectedOrder.paymentTxnId
                    ? ` · ${selectedOrder.paymentTxnId}`
                    : selectedOrder.trxId
                      ? ` · ${selectedOrder.trxId}`
                      : ''}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-3">
                <dt className="text-slate-400">Status</dt>
                <dd
                  className={`font-semibold text-right ${getStatusClass(
                    selectedOrder.status
                  )}`}
                >
                  {selectedOrder.status}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-3">
                <dt className="text-slate-400">Total Amount</dt>
                <dd className="font-mono-tabular font-bold text-[var(--primary-accent-light)] text-right">
                  {formatBdt(selectedOrder.amountBdt)}
                </dd>
              </div>
              {refundByOrderId.get(selectedOrder.id) && (
                <div className="py-2.5 flex justify-between gap-3">
                  <dt className="text-slate-400">Refund Status</dt>
                  <dd className="font-semibold text-white text-right">
                    {
                      getRefundBadge(
                        refundByOrderId.get(selectedOrder.id)!.status
                      ).label
                    }
                    {refundByOrderId.get(selectedOrder.id)?.adminNote
                      ? ` — ${refundByOrderId.get(selectedOrder.id)?.adminNote}`
                      : ''}
                  </dd>
                </div>
              )}
            </dl>

            <div className="mt-5 flex items-center justify-between gap-3">
              {canRequestRefund(
                selectedOrder,
                refundByOrderId.get(selectedOrder.id)
              ) ? (
                <button
                  type="button"
                  disabled={isBanned}
                  onClick={() => openRefundModal(selectedOrder)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 text-xs font-semibold rounded-lg cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Request Refund</span>
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="px-4 py-2 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-white text-sm font-semibold rounded-lg cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Request Refund Modal */}
      {refundTargetOrder && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="refund-modal-title"
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSubmitRefund}
            className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-modal-dark rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-amber-300 uppercase tracking-wider">
                  Wallet Refund Request
                </p>
                <h2
                  id="refund-modal-title"
                  className="font-display text-xl font-bold text-white mt-0.5"
                >
                  Order #{refundTargetOrder.orderNumber}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setRefundTargetOrder(null)}
                aria-label="Close refund modal"
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-[var(--surface-subtle-dark)] cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] text-xs space-y-1">
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Service</span>
                <span className="font-semibold text-white">
                  {refundTargetOrder.productTitle} ·{' '}
                  {refundTargetOrder.packageLabel}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Refund to Joldi Wallet</span>
                <span className="font-mono-tabular font-bold text-[var(--primary-accent-light)]">
                  {formatBdt(refundTargetOrder.amountBdt)}
                </span>
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-300 mb-2">
                Quick Select Reason
              </span>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_REFUND_REASONS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setRefundReason(preset)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                      refundReason === preset
                        ? 'theme-card-selected text-white border-[var(--primary-color)]'
                        : 'bg-[var(--page-bg-dark)] border-[var(--card-border-dark)] text-slate-300 hover:text-white hover:border-[var(--primary-border)]'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="refund-reason-textarea"
                className="block text-sm font-medium text-slate-200 mb-1.5"
              >
                Refund Reason
              </label>
              <textarea
                id="refund-reason-textarea"
                rows={3}
                maxLength={500}
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="Describe why you are requesting a refund for this order..."
                className="w-full px-3.5 py-2.5 text-sm bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] text-white placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
            </div>

            {refundError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-rose-500/15 border border-rose-500/35 text-xs font-medium text-rose-200"
              >
                {refundError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setRefundTargetOrder(null)}
                className="px-4 py-2 bg-[var(--surface-subtle-dark)] hover:bg-[var(--card-border-dark)] text-slate-200 text-sm font-semibold rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={refundSubmitting}
                className="px-4 py-2 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] disabled:opacity-60 text-white text-sm font-semibold rounded-lg cursor-pointer"
              >
                {refundSubmitting ? 'Submitting...' : 'Submit Refund Request'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
