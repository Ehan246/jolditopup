import { useMemo, useState } from 'react';
import { RefreshCw, Search, ShieldCheck, X } from 'lucide-react';
import type { AdminAuditLogAction, AdminAuditLogRecord } from '../../types/store';

interface AdminAuditLogsSectionProps {
  logs: AdminAuditLogRecord[];
  loading?: boolean;
  onRefresh: () => void;
}

const ACTION_OPTIONS: Array<{ id: 'all' | AdminAuditLogAction; label: string }> = [
  { id: 'all', label: 'All Actions' },
  { id: 'REVEAL_ORDER_CREDENTIAL', label: 'Reveal Password' },
  { id: 'COPY_ORDER_CREDENTIAL', label: 'Copy Password' },
  { id: 'COPY_ORDER_DETAILS', label: 'Copy Order Details' },
];

function getActionBadge(action: AdminAuditLogAction): { label: string; className: string } {
  switch (action) {
    case 'REVEAL_ORDER_CREDENTIAL':
      return {
        label: 'Revealed Password',
        className: 'bg-amber-950/80 text-amber-300 border-amber-700/70',
      };
    case 'COPY_ORDER_CREDENTIAL':
      return {
        label: 'Copied Password',
        className: 'bg-rose-950/80 text-rose-300 border-rose-700/70',
      };
    case 'COPY_ORDER_DETAILS':
      return {
        label: 'Copied Order Details',
        className: 'bg-cyan-950/80 text-cyan-300 border-cyan-700/70',
      };
    default:
      return {
        label: action,
        className: 'bg-slate-800 text-slate-200 border-slate-700',
      };
  }
}

function formatTimestamp(ms: number): string {
  if (!ms) return '—';
  return new Date(ms).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function AdminAuditLogsSection({
  logs,
  loading = false,
  onRefresh,
}: AdminAuditLogsSectionProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [actionFilter, setActionFilter] = useState<'all' | AdminAuditLogAction>('all');

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((entry) => {
      if (actionFilter !== 'all' && entry.action !== actionFilter) return false;
      if (!q) return true;
      return (
        entry.adminEmail.toLowerCase().includes(q) ||
        entry.adminUid.toLowerCase().includes(q) ||
        entry.orderNumber.toLowerCase().includes(q) ||
        entry.orderId.toLowerCase().includes(q) ||
        entry.fieldLabel.toLowerCase().includes(q)
      );
    });
  }, [logs, searchQuery, actionFilter]);

  return (
    <section aria-label="Security Audit Logs" className="space-y-4">
      <div className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-4 sm:p-5 text-slate-100 space-y-4 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-white flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[var(--primary-accent-light)]" aria-hidden="true" />
              <span>Audit Logs</span>
            </h1>
            <p className="mt-0.5 text-xs sm:text-sm text-slate-400">
              Immutable record of who revealed, copied, or purged order credentials ·{' '}
              <span className="font-mono-tabular text-slate-300">{filteredLogs.length}</span>{' '}
              entries
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-200 cursor-pointer disabled:opacity-50 self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <label htmlFor="audit-log-search" className="sr-only">
              Search audit logs
            </label>
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="audit-log-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search admin email, order #, or field..."
              className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-slate-950 border border-slate-700 text-slate-100 placeholder:text-slate-500 rounded-xl focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear audit search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
          <select
            aria-label="Filter by audit action"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value as 'all' | AdminAuditLogAction)}
            className="px-3 py-2 text-xs sm:text-sm bg-slate-950 border border-slate-700 text-slate-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] cursor-pointer"
          >
            {ACTION_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id} className="bg-slate-900 text-slate-100">
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {filteredLogs.length === 0 ? (
        <div className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-10 text-center space-y-2 text-slate-300">
          <p className="text-sm font-semibold text-white">No audit log entries yet</p>
          <p className="text-xs text-slate-400">
            Actions like revealing passwords, copying order details, or purging credentials will appear here.
          </p>
        </div>
      ) : (
        <div className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-950/70 border-b border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <th className="py-3 px-4">When</th>
                  <th className="py-3 px-4">Admin</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Order</th>
                  <th className="py-3 px-4">Field</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 text-xs">
                {filteredLogs.map((entry) => {
                  const badge = getActionBadge(entry.action);
                  return (
                    <tr key={entry.id} className="hover:bg-slate-800/40 transition-colors">
                      <td className="py-3 px-4 font-mono-tabular text-slate-300 whitespace-nowrap">
                        {formatTimestamp(entry.createdAtMs)}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-100 truncate max-w-[200px]">
                          {entry.adminEmail || entry.adminUid}
                        </p>
                        {entry.adminEmail && (
                          <p className="text-[10px] font-mono text-slate-500 truncate max-w-[200px]">
                            {entry.adminUid}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2 py-0.5 text-[11px] font-semibold border rounded-md ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-slate-200 whitespace-nowrap">
                        #{entry.orderNumber || entry.orderId}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-300">
                        {entry.fieldLabel || '—'}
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
