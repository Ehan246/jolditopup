import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Receipt,
  RefreshCw,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import type { OrderStatus, PaymentTransactionRecord } from '../../types/store';
import { formatBdt } from '../../utils/orderLogic';

interface AdminPaymentTransactionsSectionProps {
  transactions: PaymentTransactionRecord[];
  loading?: boolean;
  onRefresh: () => void;
}

function formatTxnTime(ts?: number): string {
  if (!ts) return '—';
  return new Date(ts).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function getTxnBadgeClass(status: OrderStatus): string {
  switch (status) {
    case 'Completed':
      return 'bg-emerald-950/80 text-emerald-300 border-emerald-700/70';
    case 'Paid':
      return 'bg-cyan-950/80 text-cyan-300 border-cyan-700/70';
    case 'Processing':
      return 'bg-amber-950/80 text-amber-300 border-amber-700/70';
    case 'Failed':
    case 'Cancelled':
      return 'bg-rose-950/80 text-rose-300 border-rose-700/70';
    case 'Pending':
    default:
      return 'bg-slate-800 text-slate-200 border-slate-700';
  }
}

export function AdminPaymentTransactionsSection({
  transactions,
  loading = false,
  onRefresh,
}: AdminPaymentTransactionsSectionProps) {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((txn) => {
      if (statusFilter !== 'all' && txn.status !== statusFilter) return false;
      if (!q) return true;
      const displayTxnId = (txn.txnId || txn.paymentTxnId || '').toLowerCase();
      const displayEmail = (txn.customerEmail || txn.userEmail || '').toLowerCase();
      return (
        txn.orderId.toLowerCase().includes(q) ||
        txn.orderNumber.toLowerCase().includes(q) ||
        displayTxnId.includes(q) ||
        txn.customerName.toLowerCase().includes(q) ||
        displayEmail.includes(q) ||
        (txn.gatewayStatus || txn.status || '').toLowerCase().includes(q)
      );
    });
  }, [transactions, searchQuery, statusFilter]);

  const stats = useMemo(() => {
    let verifiedCount = 0;
    let verifiedAmount = 0;
    let pendingCount = 0;
    let failedCount = 0;
    for (const txn of transactions) {
      if (
        txn.status === 'Paid' ||
        txn.status === 'Processing' ||
        txn.status === 'Completed'
      ) {
        verifiedCount += 1;
        verifiedAmount += txn.paidAmount ?? txn.amountBdt;
      } else if (txn.status === 'Failed' || txn.status === 'Cancelled') {
        failedCount += 1;
      } else {
        pendingCount += 1;
      }
    }
    return {
      total: transactions.length,
      verifiedCount,
      verifiedAmount,
      pendingCount,
      failedCount,
    };
  }, [transactions]);

  return (
    <section
      aria-label="Payment Transactions"
      className="space-y-5 text-slate-100"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Payment Transactions
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Live JoldiTopUp Automatic Gateway ledger tracked via server-verified webhooks &amp; redirects.
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold rounded-xl cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>Refresh Ledger</span>
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] rounded-2xl p-4">
          <p className="text-xs text-slate-400">Total Attempts</p>
          <p className="mt-1 font-mono-tabular text-xl font-bold text-white">
            {stats.total}
          </p>
        </div>
        <div className="bg-[var(--card-bg-dark)] border border-emerald-500/30 rounded-2xl p-4">
          <p className="text-xs text-emerald-300 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Verified Payments</span>
          </p>
          <p className="mt-1 font-mono-tabular text-xl font-bold text-white">
            {stats.verifiedCount}{' '}
            <span className="text-xs font-semibold text-emerald-300">
              ({formatBdt(stats.verifiedAmount)})
            </span>
          </p>
        </div>
        <div className="bg-[var(--card-bg-dark)] border border-amber-500/30 rounded-2xl p-4">
          <p className="text-xs text-amber-300 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Pending</span>
          </p>
          <p className="mt-1 font-mono-tabular text-xl font-bold text-white">
            {stats.pendingCount}
          </p>
        </div>
        <div className="bg-[var(--card-bg-dark)] border border-rose-500/30 rounded-2xl p-4">
          <p className="text-xs text-rose-300 flex items-center gap-1">
            <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Failed / Cancelled</span>
          </p>
          <p className="mt-1 font-mono-tabular text-xl font-bold text-white">
            {stats.failedCount}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(['all', 'Paid', 'Processing', 'Completed', 'Pending', 'Failed'] as const).map(
            (st) => {
              const active = statusFilter === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${
                    active
                      ? 'bg-[var(--primary-color)] text-white'
                      : 'bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  {st === 'all' ? 'All' : st}
                </button>
              );
            }
          )}
        </div>

        <div className="relative w-full md:w-72">
          <label htmlFor="payment-txn-search" className="sr-only">
            Search payment transactions
          </label>
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="payment-txn-search"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Order ID, Txn ID, email..."
            className="w-full pl-9 pr-8 py-2 text-xs bg-slate-950 border border-slate-700 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] rounded-2xl p-10 text-center space-y-2">
          <div className="w-11 h-11 rounded-xl bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
            <Receipt className="w-5 h-5" aria-hidden="true" />
          </div>
          <p className="text-sm font-semibold text-white">
            No payment transactions found
          </p>
          <p className="text-xs text-slate-400">
            Automated JoldiTopUp Automatic Gateway payments from checkout and wallet deposits will appear here.
          </p>
        </div>
      ) : (
        <div className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-950/70 border-b border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <th className="py-3 px-4">Reference</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Txn ID</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 text-xs">
                {filtered.map((txn) => {
                  const displayTxnId = txn.txnId || txn.paymentTxnId || '';
                  const displayEmail = txn.customerEmail || txn.userEmail || '';
                  const displayStatus = txn.status || 'Pending';
                  const hasDistinctGatewayStatus =
                    Boolean(txn.gatewayStatus) &&
                    txn.gatewayStatus!.toLowerCase() !== displayStatus.toLowerCase();
                  return (
                    <tr
                      key={txn.id}
                      className="hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="font-mono-tabular font-bold text-white">
                          #{txn.orderNumber || txn.orderId}
                        </p>
                        <p className="font-mono-tabular text-[11px] text-slate-400">
                          {txn.orderId}
                        </p>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-200">
                        {txn.type === 'deposit' ? 'Deposit' : 'Order'}
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-slate-200 whitespace-nowrap">
                        {displayTxnId ||
                          (displayStatus === 'Pending' ? (
                            <span className="text-slate-500">Awaiting callback</span>
                          ) : (
                            <span
                              className="text-slate-500"
                              title={txn.failureReason || undefined}
                            >
                              —
                            </span>
                          ))}
                      </td>
                      <td className="py-3 px-4 max-w-[180px]">
                        <p className="font-semibold text-slate-100 truncate">
                          {txn.customerName}
                        </p>
                        {displayEmail && (
                          <p className="text-[11px] text-slate-400 truncate">
                            {displayEmail}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono-tabular font-bold text-right whitespace-nowrap text-[var(--primary-accent-light)]">
                        {formatBdt(txn.paidAmount ?? txn.amountBdt)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${getTxnBadgeClass(
                            displayStatus
                          )}`}
                        >
                          {displayStatus}
                        </span>
                        {hasDistinctGatewayStatus && (
                          <p className="mt-0.5 text-[10px] text-slate-400">
                            Gateway: {txn.gatewayStatus}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-slate-400 whitespace-nowrap">
                        {formatTxnTime(txn.paidAtMs || txn.createdAtMs)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
