import { useMemo, useState } from 'react';
import { CheckCircle2, RotateCcw, Search, X, XCircle } from 'lucide-react';
import type { RefundRequest, RefundStatus } from '../../types/store';
import {
  filterAdminRefunds,
  validateAdminRefundNote,
} from '../../utils/adminLogic';
import { formatBdt } from '../../utils/orderLogic';

interface AdminRefundsSectionProps {
  refunds: RefundRequest[];
  onProcessRefund: (
    refund: RefundRequest,
    nextStatus: 'Approved' | 'Rejected',
    adminNote?: string
  ) => Promise<void>;
}

export function AdminRefundsSection({
  refunds,
  onProcessRefund,
}: AdminRefundsSectionProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | RefundStatus>('Pending');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const pendingCount = useMemo(
    () => refunds.filter((r) => r.status === 'Pending').length,
    [refunds]
  );

  const filtered = useMemo(
    () => filterAdminRefunds(refunds, statusFilter, searchQuery),
    [refunds, statusFilter, searchQuery]
  );

  const handleDecision = async (
    refund: RefundRequest,
    decision: 'Approved' | 'Rejected'
  ) => {
    setErrorMsg(null);
    setSuccessMsg(null);

    const note = notesById[refund.id] ?? '';
    const check = validateAdminRefundNote(note);
    if (!check.valid) {
      setErrorMsg(check.error ?? 'Invalid admin note.');
      return;
    }

    setBusyId(refund.id);
    try {
      await onProcessRefund(refund, decision, note);
      setSuccessMsg(
        decision === 'Approved'
          ? `Approved refund #${refund.requestNumber} for Order #${refund.orderNumber} and credited ${formatBdt(
              refund.amountBdt
            )} to wallet.`
          : `Rejected refund request #${refund.requestNumber} for Order #${refund.orderNumber}.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to process refund request.'
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section aria-label="Refund Requests Management" className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Refund Requests
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Review customer refund requests. Approving a request automatically credits the order amount to the user&apos;s Joldi Wallet.
          </p>
        </div>

        <div className="relative w-full md:w-72 shrink-0">
          <label htmlFor="admin-refunds-search" className="sr-only">
            Search refunds by RF#, Order#, Customer, or Reason
          </label>
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="admin-refunds-search"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search RF#, Order#, User..."
            className="w-full pl-9 pr-8 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear refund search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Filter refund requests by status"
        className="flex flex-wrap items-center gap-1.5"
      >
        {(
          [
            { id: 'Pending', label: `Pending (${pendingCount})` },
            { id: 'Approved', label: 'Approved' },
            { id: 'Rejected', label: 'Rejected' },
            { id: 'all', label: 'All Requests' },
          ] as const
        ).map((tab) => {
          const active = statusFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setStatusFilter(tab.id)}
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

      {filtered.length === 0 ? (
        <div className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl p-10 text-center space-y-2">
          <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
            <RotateCcw className="w-5 h-5" aria-hidden="true" />
          </div>
          <p className="text-sm font-medium text-slate-700">
            {statusFilter === 'Pending'
              ? 'No pending refund requests right now.'
              : 'No refund requests match your search or filter.'}
          </p>
        </div>
      ) : (
        <>
          {/* Mobile Cards */}
          <div className="lg:hidden space-y-3">
            {filtered.map((req) => (
              <article
                key={req.id}
                className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono-tabular text-xs font-bold text-slate-500">
                      #{req.requestNumber} · Order #{req.orderNumber}
                    </p>
                    <p className="font-semibold text-sm text-slate-900 mt-0.5">
                      {req.customerName}
                    </p>
                    {req.userEmail && (
                      <p className="text-xs text-slate-500">{req.userEmail}</p>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono-tabular text-sm font-bold text-[var(--primary-text)]">
                      {formatBdt(req.amountBdt)}
                    </p>
                    <p
                      className={`text-xs font-semibold ${
                        req.status === 'Approved'
                          ? 'text-emerald-700'
                          : req.status === 'Rejected'
                            ? 'text-rose-600'
                            : 'text-amber-700'
                      }`}
                    >
                      {req.status}
                    </p>
                  </div>
                </div>

                <div className="text-xs bg-[var(--surface-subtle)] border border-slate-100 rounded-lg p-2.5 space-y-1">
                  <p className="font-semibold text-slate-800">
                    {req.productTitle} · {req.packageLabel}
                  </p>
                  <p className="text-slate-600">Reason: {req.reason}</p>
                  {req.adminNote && (
                    <p className="text-slate-500">Admin note: {req.adminNote}</p>
                  )}
                </div>

                {req.status === 'Pending' && (
                  <div className="space-y-2 pt-1">
                    <input
                      type="text"
                      value={notesById[req.id] ?? ''}
                      onChange={(e) =>
                        setNotesById((prev) => ({
                          ...prev,
                          [req.id]: e.target.value,
                        }))
                      }
                      placeholder="Optional admin note..."
                      className="w-full px-3 py-1.5 text-xs bg-[var(--card-bg)] border border-[var(--card-border)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => void handleDecision(req, 'Approved')}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Approve &amp; Refund</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => void handleDecision(req, 'Rejected')}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60"
                      >
                        <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Reject</span>
                      </button>
                    </div>
                  </div>
                )}
              </article>
            ))}
          </div>

          {/* Desktop Table */}
          <div className="hidden lg:block bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[var(--surface-subtle)] border-b border-[var(--card-border)] text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    <th className="py-3 px-3.5">Request &amp; Order</th>
                    <th className="py-3 px-3.5">Customer</th>
                    <th className="py-3 px-3.5">Product &amp; Reason</th>
                    <th className="py-3 px-3.5 text-right">Refund Amount</th>
                    <th className="py-3 px-3.5">Status</th>
                    <th className="py-3 px-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filtered.map((req) => (
                    <tr key={req.id} className="hover:bg-[var(--surface-subtle)]/70 align-top">
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        <p className="font-mono-tabular font-bold text-slate-900">
                          #{req.requestNumber}
                        </p>
                        <p className="font-mono-tabular text-[11px] text-slate-500">
                          Order #{req.orderNumber}
                        </p>
                      </td>
                      <td className="py-3 px-3.5 max-w-[180px]">
                        <p className="font-semibold text-slate-900 truncate">
                          {req.customerName}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {req.userEmail || req.userId}
                        </p>
                      </td>
                      <td className="py-3 px-3.5 max-w-[260px] space-y-1">
                        <p className="font-semibold text-slate-900 truncate">
                          {req.productTitle} · {req.packageLabel}
                        </p>
                        <p className="text-slate-600 break-words">{req.reason}</p>
                        {req.status === 'Pending' ? (
                          <input
                            type="text"
                            value={notesById[req.id] ?? ''}
                            onChange={(e) =>
                              setNotesById((prev) => ({
                                ...prev,
                                [req.id]: e.target.value,
                              }))
                            }
                            placeholder="Optional note for user..."
                            className="mt-1 w-full px-2.5 py-1 text-[11px] bg-[var(--card-bg)] border border-[var(--card-border)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                          />
                        ) : req.adminNote ? (
                          <p className="text-[11px] text-slate-500">
                            Note: {req.adminNote}
                          </p>
                        ) : null}
                      </td>
                      <td className="py-3 px-3.5 font-mono-tabular font-bold text-slate-900 text-right whitespace-nowrap">
                        {formatBdt(req.amountBdt)}
                      </td>
                      <td className="py-3 px-3.5 font-semibold whitespace-nowrap">
                        <span
                          className={
                            req.status === 'Approved'
                              ? 'text-emerald-700'
                              : req.status === 'Rejected'
                                ? 'text-rose-600'
                                : 'text-amber-700'
                          }
                        >
                          {req.status}
                        </span>
                      </td>
                      <td className="py-3 px-3.5 text-right whitespace-nowrap">
                        {req.status === 'Pending' ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyId === req.id}
                              onClick={() => void handleDecision(req, 'Approved')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg cursor-pointer disabled:opacity-60"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyId === req.id}
                              onClick={() => void handleDecision(req, 'Rejected')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[var(--card-bg)] border border-rose-200 hover:bg-rose-50 text-rose-700 font-semibold rounded-lg cursor-pointer disabled:opacity-60"
                            >
                              <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Reject</span>
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            Processed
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
