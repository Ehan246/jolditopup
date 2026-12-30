import { useMemo, useState } from 'react';
import {
  BarChart3,
  Clock,
  CreditCard,
  TrendingUp,
  Users,
} from 'lucide-react';
import type {
  DepositRecord,
  OrderRecord,
  RefundRequest,
  SupportTicket,
  UserProfile,
} from '../../types/store';
import {
  buildDailySalesSeries,
  computeAdminOverviewStats,
} from '../../utils/adminLogic';
import { formatBdt } from '../../utils/orderLogic';

interface AdminOverviewSectionProps {
  orders: OrderRecord[];
  deposits: DepositRecord[];
  users: UserProfile[];
  tickets: SupportTicket[];
  refundRequests?: RefundRequest[];
  onNavigateSection: (
    section:
      | 'orders'
      | 'catalog'
      | 'users'
      | 'payments'
      | 'refunds'
      | 'notice'
      | 'branding'
      | 'banners'
      | 'popup'
      | 'gateway'
      | 'support-footer'
  ) => void;
}

export function AdminOverviewSection({
  orders,
  deposits,
  users,
  tickets,
  refundRequests = [],
  onNavigateSection,
}: AdminOverviewSectionProps) {
  const [chartDays, setChartDays] = useState<7 | 14>(7);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const stats = useMemo(
    () =>
      computeAdminOverviewStats(
        orders,
        deposits,
        users,
        tickets,
        Date.now(),
        refundRequests
      ),
    [orders, deposits, users, tickets, refundRequests]
  );

  const series = useMemo(
    () => buildDailySalesSeries(orders, chartDays),
    [orders, chartDays]
  );

  const maxSales = useMemo(
    () =>
      Math.max(
        100,
        ...series.map((pt) =>
          Number.isFinite(Number(pt.salesBdt)) ? Number(pt.salesBdt) : 0
        )
      ),
    [series]
  );

  const periodTotal = useMemo(
    () => series.reduce((sum, pt) => sum + pt.salesBdt, 0),
    [series]
  );

  const periodOrders = useMemo(
    () => series.reduce((sum, pt) => sum + pt.orderCount, 0),
    [series]
  );

  const focusedPoint = useMemo(() => {
    if (hoveredKey) {
      return series.find((p) => p.dateKey === hoveredKey) ?? series[series.length - 1];
    }
    return series[series.length - 1];
  }, [series, hoveredKey]);

  return (
    <section aria-label="Admin Overview" className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Admin Overview
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Live store revenue, order backlog, and customer activity across JoldiTopUp.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigateSection('payments')}
            className="px-3.5 py-2 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
          >
            Verify Payments ({stats.pendingPaymentsCount})
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('refunds')}
            className="px-3.5 py-2 bg-[var(--card-bg)] border border-[var(--card-border)] hover:border-amber-300 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
          >
            Refunds ({stats.pendingRefundsCount ?? 0})
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('orders')}
            className="px-3.5 py-2 bg-[var(--card-bg)] border border-[var(--card-border)] hover:border-[var(--primary-border-soft)] text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
          >
            Manage Orders
          </button>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">
              Total Sales (Today)
            </span>
            <span className="w-8 h-8 rounded-lg bg-[var(--primary-light)] text-[var(--primary-text)] flex items-center justify-center">
              <TrendingUp className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>
          <p className="font-mono-tabular text-2xl font-bold text-slate-900">
            {formatBdt(stats.todaySalesBdt)}
          </p>
          <p className="text-xs text-slate-500 tabular-nums">
            {stats.todayOrderCount} orders today · Week: {formatBdt(stats.weekSalesBdt)}
          </p>
        </div>

        <div className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">
              This Month Sales
            </span>
            <span className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <BarChart3 className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>
          <p className="font-mono-tabular text-2xl font-bold text-slate-900">
            {formatBdt(stats.monthSalesBdt)}
          </p>
          <p className="text-xs text-slate-500 tabular-nums">
            7-Day Total: {formatBdt(stats.weekSalesBdt)}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigateSection('orders')}
          className="text-left bg-[var(--card-bg)] border border-[var(--card-border)] glass-card hover:border-amber-300 rounded-xl p-5 space-y-2 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">
              Pending Orders
            </span>
            <span className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center">
              <Clock className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>
          <p className="font-mono-tabular text-2xl font-bold text-slate-900">
            {stats.pendingOrdersCount}
          </p>
          <p className="text-xs text-slate-500 tabular-nums">
            {stats.processingOrdersCount} processing · {stats.pendingPaymentsCount} payments to verify
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateSection('users')}
          className="text-left bg-[var(--card-bg)] border border-[var(--card-border)] glass-card hover:border-[var(--primary-border-soft)] rounded-xl p-5 space-y-2 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">
              Registered Users
            </span>
            <span className="w-8 h-8 rounded-lg bg-sky-50 text-sky-700 flex items-center justify-center">
              <Users className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>
          <p className="font-mono-tabular text-2xl font-bold text-slate-900">
            {stats.totalUsersCount}
          </p>
          <p className="text-xs text-slate-500 tabular-nums">
            {stats.openTicketsCount} open support tickets
          </p>
        </button>
      </div>

      {/* Daily Sales Chart */}
      <div className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Daily Sales Trend
            </h2>
            <p className="text-xs text-slate-500 tabular-nums">
              {chartDays}-day total: <strong className="text-slate-800">{formatBdt(periodTotal)}</strong> across {periodOrders} valid orders
            </p>
          </div>

          <div className="flex items-center gap-3">
            {focusedPoint && (
              <div className="hidden sm:block text-right pr-2 border-r border-[var(--card-border)]">
                <p className="text-[11px] font-medium text-slate-500">
                  {focusedPoint.label}
                </p>
                <p className="font-mono-tabular text-xs font-bold text-[var(--primary-text)]">
                  {formatBdt(focusedPoint.salesBdt)} ({focusedPoint.orderCount} orders)
                </p>
              </div>
            )}

            <div
              role="tablist"
              aria-label="Chart date range"
              className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
            >
              {([7, 14] as const).map((days) => {
                const active = chartDays === days;
                return (
                  <button
                    key={days}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setChartDays(days)}
                    className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--card-bg)] text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {days} Days
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Responsive Column Bar Chart */}
        <div className="pt-2">
          <div className="h-52 flex items-end gap-1.5 sm:gap-3 border-b border-[var(--card-border)] pb-2">
            {series.map((pt) => {
              const pct = Math.max(
                pt.salesBdt > 0 ? 8 : 3,
                Math.round((pt.salesBdt / maxSales) * 100)
              );
              const isFocused = focusedPoint?.dateKey === pt.dateKey;
              return (
                <button
                  key={pt.dateKey}
                  type="button"
                  onMouseEnter={() => setHoveredKey(pt.dateKey)}
                  onFocus={() => setHoveredKey(pt.dateKey)}
                  aria-label={`${pt.label}: ${formatBdt(pt.salesBdt)}, ${pt.orderCount} orders`}
                  className="flex-1 h-full flex flex-col justify-end items-center group cursor-pointer focus-visible:outline-none"
                >
                  <span
                    className={`font-mono-tabular text-[10px] font-semibold mb-1 transition-opacity ${
                      isFocused || pt.salesBdt > 0
                        ? 'opacity-100 text-slate-700'
                        : 'opacity-0 group-hover:opacity-100 text-slate-500'
                    }`}
                  >
                    {pt.salesBdt > 0 ? `৳${pt.salesBdt}` : ''}
                  </span>
                  <div
                    className={`w-full max-w-[40px] rounded-t-md transition-all duration-200 ${
                      pt.salesBdt === 0
                        ? 'bg-slate-100'
                        : isFocused
                          ? 'bg-[var(--primary-color)]'
                          : 'bg-[var(--primary-color)] group-hover:bg-[var(--primary-color)]'
                    }`}
                    style={{ height: `${pct}%` }}
                  />
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-1.5 sm:gap-3 pt-2">
            {series.map((pt) => (
              <span
                key={pt.dateKey}
                className="flex-1 text-center text-[10px] sm:text-[11px] font-medium text-slate-500 truncate"
              >
                {pt.label}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Quick Operational Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl p-5 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Manual Payment Queue
            </p>
            <p className="font-display text-lg font-bold text-slate-900">
              {stats.pendingPaymentsCount} transactions awaiting verification
            </p>
            <p className="text-xs text-slate-600">
              Review bKash, Nagad, Rocket, and Upay TrxIDs submitted for orders and wallet top-ups.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSection('payments')}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg shrink-0 cursor-pointer inline-flex items-center gap-1.5"
          >
            <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Open Queue</span>
          </button>
        </div>

        <div className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl p-5 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Support Inbox
            </p>
            <p className="font-display text-lg font-bold text-slate-900">
              {stats.openTicketsCount} active customer tickets
            </p>
            <p className="text-xs text-slate-600">
              Reply to order inquiries, update ticket statuses, and manage MFS checkout numbers.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSection('support-footer')}
            className="px-4 py-2 bg-[var(--card-bg)] border border-slate-300 hover:bg-[var(--surface-subtle)] text-slate-800 text-xs font-semibold rounded-lg shrink-0 cursor-pointer"
          >
            Open Inbox
          </button>
        </div>
      </div>
    </section>
  );
}
