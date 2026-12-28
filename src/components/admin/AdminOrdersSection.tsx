import { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CreditCard,
  Filter,
  Gamepad2,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingBag,
  X,
} from 'lucide-react';
import type {
  AdminOrderFilterCriteria,
  EffectiveOrderStatus,
  OrderDateRangePreset,
  OrderRecord,
  OrderSortOption,
  OrderStatus,
  OrderStatusFilter,
  PaymentMethodConfig,
  PaymentMethodId,
  RefundRequest,
  TopupProduct,
} from '../../types/store';
import {
  buildRefundedOrderIdSet,
  computeOrderStatusCounts,
  countActiveOrderFilters,
  DEFAULT_ADMIN_ORDER_FILTERS,
  extractOrderGameOptions,
  filterAndSortAdminOrders,
  paginateItems,
  resolveEffectiveOrderStatus,
} from '../../utils/adminLogic';
import { formatPaymentMethodLabel } from '../../utils/checkoutLogic';
import { formatBdt } from '../../utils/orderLogic';
import { SkeletonRow } from '../Skeletons';

interface AdminOrdersSectionProps {
  orders: OrderRecord[];
  catalogProducts?: TopupProduct[];
  refundRequests?: RefundRequest[];
  paymentMethods?: PaymentMethodConfig[];
  loading?: boolean;
  onUpdateStatus: (orderId: string, nextStatus: OrderStatus) => Promise<void>;
  onFixFeedNames?: () => Promise<number>;
}

const EDITABLE_STATUSES: OrderStatus[] = [
  'Pending',
  'Paid',
  'Processing',
  'Completed',
  'Failed',
  'Cancelled',
];

const STATUS_TABS: Array<{ id: OrderStatusFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'Pending', label: 'Pending' },
  { id: 'Paid', label: 'Paid' },
  { id: 'Processing', label: 'Processing' },
  { id: 'Completed', label: 'Completed' },
  { id: 'Failed', label: 'Failed' },
  { id: 'Cancelled', label: 'Cancelled' },
  { id: 'Refunded', label: 'Refunded' },
];

const DATE_PRESETS: Array<{ id: OrderDateRangePreset; label: string }> = [
  { id: 'all', label: 'All Dates' },
  { id: 'today', label: 'Today' },
  { id: 'last7', label: 'Last 7 Days' },
  { id: 'month', label: 'This Month' },
  { id: 'custom', label: 'Custom Date Range' },
];

const PAYMENT_OPTIONS: Array<{ id: 'all' | PaymentMethodId; label: string }> = [
  { id: 'all', label: 'All Payment Methods' },
  { id: 'emonpay', label: 'JoldiTopUp Automatic Gateway' },
  { id: 'moynapay', label: 'MoynaPay (Old)' },
  { id: 'bkash', label: 'bKash' },
  { id: 'nagad', label: 'Nagad' },
  { id: 'rocket', label: 'Rocket' },
  { id: 'bangla_qr', label: 'Bangla QR' },
  { id: 'bank_transfer', label: 'Bank Transfer' },
  { id: 'upay', label: 'Upay' },
  { id: 'wallet', label: 'Wallet' },
];

const SORT_OPTIONS: Array<{ id: OrderSortOption; label: string }> = [
  { id: 'newest', label: 'Newest First' },
  { id: 'oldest', label: 'Oldest First' },
  { id: 'highest_amount', label: 'Highest Amount' },
];

const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;

function formatDateTime(ts: number): string {
  return new Date(ts).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function getStatusBadgeClass(status: EffectiveOrderStatus): string {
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
    case 'Refunded':
      return 'bg-sky-950/80 text-sky-300 border-sky-700/70';
    case 'Pending':
    default:
      return 'bg-slate-800 text-slate-200 border-slate-700';
  }
}

export function AdminOrdersSection({
  orders,
  catalogProducts = [],
  refundRequests = [],
  paymentMethods = [],
  loading = false,
  onUpdateStatus,
  onFixFeedNames,
}: AdminOrdersSectionProps) {
  const [filters, setFilters] = useState<AdminOrderFilterCriteria>(
    DEFAULT_ADMIN_ORDER_FILTERS
  );
  const [pageSize, setPageSize] = useState<number>(10);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState<boolean>(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [fixingFeedNames, setFixingFeedNames] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleFixFeedNamesClick = async () => {
    if (!onFixFeedNames || fixingFeedNames) return;
    setFixingFeedNames(true);
    setErrorMsg(null);
    try {
      await onFixFeedNames();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to backfill feed customer names.'
      );
    } finally {
      setFixingFeedNames(false);
    }
  };

  const handleCopyDetail = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setCopiedKey(key);
    }
  };

  const refundedOrderIds = useMemo(
    () => buildRefundedOrderIdSet(refundRequests),
    [refundRequests]
  );

  const statusCounts = useMemo(
    () => computeOrderStatusCounts(orders, refundedOrderIds),
    [orders, refundedOrderIds]
  );

  const gameOptions = useMemo(
    () => extractOrderGameOptions(orders, catalogProducts),
    [orders, catalogProducts]
  );

  const paymentFilterOptions = useMemo(() => {
    const seen = new Set<string>(['all']);
    const list: Array<{ id: string; label: string }> = [
      { id: 'all', label: 'All Payment Methods' },
    ];
    for (const pm of paymentMethods) {
      if (pm?.id && !seen.has(pm.id)) {
        seen.add(pm.id);
        list.push({ id: pm.id, label: pm.name || pm.id });
      }
    }
    for (const ord of orders) {
      if (ord.paymentMethod && !seen.has(ord.paymentMethod)) {
        seen.add(ord.paymentMethod);
        list.push({
          id: ord.paymentMethod,
          label: formatPaymentMethodLabel(ord.paymentMethod, paymentMethods),
        });
      }
    }
    for (const def of PAYMENT_OPTIONS) {
      if (!seen.has(def.id)) {
        seen.add(def.id);
        list.push({ id: def.id, label: def.label });
      }
    }
    return list;
  }, [paymentMethods, orders]);

  const activeFilterCount = useMemo(
    () => countActiveOrderFilters(filters),
    [filters]
  );

  const filteredAndSorted = useMemo(
    () => filterAndSortAdminOrders(orders, filters, refundedOrderIds),
    [orders, filters, refundedOrderIds]
  );

  const pagination = useMemo(
    () => paginateItems(filteredAndSorted, currentPage, pageSize),
    [filteredAndSorted, currentPage, pageSize]
  );

  const updateFilter = <K extends keyof AdminOrderFilterCriteria>(
    key: K,
    value: AdminOrderFilterCriteria[K]
  ) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setCurrentPage(1);
  };

  const handleClearFilters = () => {
    setFilters(DEFAULT_ADMIN_ORDER_FILTERS);
    setCurrentPage(1);
  };

  const handleStatusChange = async (orderId: string, nextStatus: OrderStatus) => {
    setErrorMsg(null);
    setUpdatingId(orderId);
    try {
      await onUpdateStatus(orderId, nextStatus);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to update order status.'
      );
    } finally {
      setUpdatingId(null);
    }
  };

  const visiblePageNumbers = useMemo(() => {
    const total = pagination.totalPages;
    const cur = pagination.currentPage;
    if (total <= 5) {
      return Array.from({ length: total }, (_, idx) => idx + 1);
    }
    const pages: Array<number | 'ellipsis-left' | 'ellipsis-right'> = [1];
    if (cur > 3) pages.push('ellipsis-left');
    const start = Math.max(2, cur - 1);
    const end = Math.min(total - 1, cur + 1);
    for (let p = start; p <= end; p += 1) {
      pages.push(p);
    }
    if (cur < total - 2) pages.push('ellipsis-right');
    pages.push(total);
    return pages;
  }, [pagination.currentPage, pagination.totalPages]);

  return (
    <section aria-label="Order Management" className="space-y-4">
      {/* Dark Filter & Control Bar */}
      <div className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-4 sm:p-5 text-slate-100 space-y-4 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-white">
              Order Management
            </h1>
            <p className="mt-0.5 text-xs sm:text-sm text-slate-400">
              Filter by status, game, date range, or payment method ·{' '}
              <span className="font-mono-tabular text-slate-300">
                {filteredAndSorted.length}
              </span>{' '}
              of{' '}
              <span className="font-mono-tabular text-slate-300">
                {orders.length}
              </span>{' '}
              orders shown
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Search Input */}
            <div className="relative flex-1 sm:w-72 min-w-[200px]">
              <label htmlFor="admin-orders-search" className="sr-only">
                Search orders by Player ID, TrxID, or User Email
              </label>
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="admin-orders-search"
                type="text"
                value={filters.searchQuery}
                onChange={(e) => updateFilter('searchQuery', e.target.value)}
                placeholder="Search Player ID, TrxID, or Email..."
                className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-slate-950 border border-slate-700 text-slate-100 placeholder:text-slate-500 rounded-xl focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
              {filters.searchQuery && (
                <button
                  type="button"
                  onClick={() => updateFilter('searchQuery', '')}
                  aria-label="Clear order search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Mobile Collapsible Filter Toggle */}
            <button
              type="button"
              onClick={() => setMobileFiltersOpen((prev) => !prev)}
              aria-expanded={mobileFiltersOpen}
              aria-controls="admin-orders-filter-controls"
              className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 cursor-pointer shrink-0"
            >
              <Filter className="w-3.5 h-3.5 text-[var(--primary-accent-light)]" aria-hidden="true" />
              <span>Filters</span>
              {activeFilterCount > 0 && (
                <span className="font-mono-tabular px-1.5 py-0.5 text-[10px] rounded-md bg-[var(--primary-color)] text-white">
                  {activeFilterCount}
                </span>
              )}
              {mobileFiltersOpen ? (
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>

            {/* Fix Feed Names Button */}
            {onFixFeedNames && (
              <button
                type="button"
                onClick={() => void handleFixFeedNamesClick()}
                disabled={fixingFeedNames}
                title="Backfill missing or truncated customer names in the Homepage Latest Orders feed from Orders"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors shrink-0"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${fixingFeedNames ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{fixingFeedNames ? 'Fixing...' : 'Fix Feed Names'}</span>
              </button>
            )}

            {/* Clear Filters Button */}
            <button
              type="button"
              onClick={handleClearFilters}
              disabled={activeFilterCount === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Clear Filters</span>
            </button>
          </div>
        </div>

        {/* Collapsible on small screens, always open on desktop */}
        <div
          id="admin-orders-filter-controls"
          className={`${mobileFiltersOpen ? 'block' : 'hidden'} lg:block space-y-3 pt-3 border-t border-slate-800`}
        >
          {/* Status Filter Tabs */}
          <div
            role="tablist"
            aria-label="Filter orders by status"
            className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-950 border border-slate-800 rounded-xl"
          >
            {STATUS_TABS.map((tab) => {
              const active = filters.status === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => updateFilter('status', tab.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[var(--primary-color)] text-white shadow-xs'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <span>{tab.label}</span>{' '}
                  <span
                    className={`font-mono-tabular ${
                      active ? 'text-[var(--primary-light)]' : 'text-slate-400'
                    }`}
                  >
                    ({statusCounts[tab.id]})
                  </span>
                </button>
              );
            })}
          </div>

          {/* Dropdown Filters & Sorting Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            {/* Game Dropdown */}
            <div>
              <label
                htmlFor="filter-order-game"
                className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 mb-1"
              >
                <Gamepad2 className="w-3.5 h-3.5 text-[var(--primary-accent-light)]" aria-hidden="true" />
                <span>Game / Service</span>
              </label>
              <select
                id="filter-order-game"
                value={filters.productId}
                onChange={(e) => updateFilter('productId', e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-700 text-slate-100 rounded-xl cursor-pointer focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              >
                <option value="all">All Games &amp; Services</option>
                {gameOptions.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
              </select>
            </div>

            {/* Date Range Picker Preset */}
            <div>
              <label
                htmlFor="filter-order-date"
                className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 mb-1"
              >
                <Calendar className="w-3.5 h-3.5 text-[var(--primary-accent-light)]" aria-hidden="true" />
                <span>Date Range</span>
              </label>
              <select
                id="filter-order-date"
                value={filters.datePreset}
                onChange={(e) =>
                  updateFilter('datePreset', e.target.value as OrderDateRangePreset)
                }
                className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-700 text-slate-100 rounded-xl cursor-pointer focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              >
                {DATE_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Payment Method Dropdown */}
            <div>
              <label
                htmlFor="filter-order-payment"
                className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 mb-1"
              >
                <CreditCard className="w-3.5 h-3.5 text-[var(--primary-accent-light)]" aria-hidden="true" />
                <span>Payment Method</span>
              </label>
              <select
                id="filter-order-payment"
                value={filters.paymentMethod}
                onChange={(e) =>
                  updateFilter(
                    'paymentMethod',
                    e.target.value as 'all' | PaymentMethodId
                  )
                }
                className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-700 text-slate-100 rounded-xl cursor-pointer focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              >
                {paymentFilterOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Sort Dropdown */}
            <div>
              <label
                htmlFor="filter-order-sort"
                className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 mb-1"
              >
                <ArrowUpDown className="w-3.5 h-3.5 text-[var(--primary-accent-light)]" aria-hidden="true" />
                <span>Sort Orders</span>
              </label>
              <select
                id="filter-order-sort"
                value={filters.sortBy}
                onChange={(e) =>
                  updateFilter('sortBy', e.target.value as OrderSortOption)
                }
                className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-700 text-slate-100 rounded-xl cursor-pointer focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Custom Date Range Pickers */}
          {filters.datePreset === 'custom' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label
                  htmlFor="filter-order-start-date"
                  className="block text-[11px] font-semibold text-slate-400 mb-1"
                >
                  Start Date
                </label>
                <input
                  id="filter-order-start-date"
                  type="date"
                  value={filters.customStartDate}
                  onChange={(e) =>
                    updateFilter('customStartDate', e.target.value)
                  }
                  className="w-full px-3 py-2 text-xs font-mono-tabular bg-slate-950 border border-slate-700 text-slate-100 rounded-xl [color-scheme:dark] focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                />
              </div>
              <div>
                <label
                  htmlFor="filter-order-end-date"
                  className="block text-[11px] font-semibold text-slate-400 mb-1"
                >
                  End Date
                </label>
                <input
                  id="filter-order-end-date"
                  type="date"
                  value={filters.customEndDate}
                  onChange={(e) => updateFilter('customEndDate', e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono-tabular bg-slate-950 border border-slate-700 text-slate-100 rounded-xl [color-scheme:dark] focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-rose-950 border border-rose-800 text-xs font-medium text-rose-200"
        >
          {errorMsg}
        </div>
      )}

      {loading && orders.length === 0 ? (
        <div role="status" aria-live="polite" aria-busy="true" className="space-y-4">
          <span className="sr-only">Loading admin orders...</span>
          <div className="lg:hidden space-y-3">
            {Array.from({ length: 4 }).map((_, idx) => (
              <SkeletonRow key={idx} variant="order-card" />
            ))}
          </div>
          <div className="hidden lg:block bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl overflow-hidden text-slate-100">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-950/70 border-b border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    <th className="py-3 px-3.5">Order ID</th>
                    <th className="py-3 px-3.5">User</th>
                    <th className="py-3 px-3.5">Game &amp; Package</th>
                    <th className="py-3 px-3.5">Player ID</th>
                    <th className="py-3 px-3.5 text-right">Amount</th>
                    <th className="py-3 px-3.5">Payment / TrxID</th>
                    <th className="py-3 px-3.5">Date</th>
                    <th className="py-3 px-3.5">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <SkeletonRow key={idx} variant="table" columns={8} />
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : filteredAndSorted.length === 0 ? (
        <div className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-10 text-center space-y-3 text-slate-300">
          <div className="w-11 h-11 rounded-xl bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
            <ShoppingBag className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-white">
              No orders match your current filters
            </p>
            <p className="text-xs text-slate-400">
              Try adjusting the status tab, game, date range, payment method, or search query.
            </p>
          </div>
          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-white text-xs font-semibold rounded-xl cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Clear Filters</span>
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Mobile / Tablet Stacked Dark Order Cards */}
          <div className="lg:hidden space-y-3">
            {pagination.items.map((ord) => {
              const effectiveStatus = resolveEffectiveOrderStatus(
                ord,
                refundedOrderIds
              );
              const isRefunded = effectiveStatus === 'Refunded';

              return (
                <article
                  key={ord.id}
                  className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-4 space-y-3 text-slate-100"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-mono-tabular text-xs font-bold text-slate-400">
                        #{ord.orderNumber} · {formatDateTime(ord.createdAtMs)}
                      </p>
                      <p className="text-sm font-bold text-white mt-0.5">
                        {ord.productTitle}
                      </p>
                      <p className="text-xs text-slate-400">{ord.packageLabel}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono-tabular text-sm font-bold text-[var(--primary-accent-light)]">
                        {formatBdt(ord.amountBdt)}
                      </p>
                      {ord.couponCode && (
                        <p className="mt-0.5 font-mono-tabular text-[11px] font-semibold text-emerald-400">
                          {ord.couponCode}
                          {typeof ord.discountBdt === 'number' && ord.discountBdt > 0
                            ? ` (-${formatBdt(ord.discountBdt)})`
                            : ''}
                        </p>
                      )}
                    </div>
                  </div>

                  <dl className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-slate-800">
                    <div>
                      <dt className="text-slate-400">User</dt>
                      <dd className="font-medium text-slate-100 truncate">
                        {ord.customerName}
                      </dd>
                      {ord.userEmail && (
                        <dd className="text-[11px] text-slate-400 truncate">
                          {ord.userEmail}
                        </dd>
                      )}
                    </div>
                    <div>
                      <dt className="text-slate-400">Player ID</dt>
                      <dd className="font-mono-tabular font-semibold text-slate-100 break-all">
                        {ord.playerUid}
                        {ord.zoneId ? ` (${ord.zoneId})` : ''}
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-slate-400">Payment &amp; TrxID</dt>
                      <dd className="font-mono-tabular text-slate-200">
                        {formatPaymentMethodLabel(ord.paymentMethod, paymentMethods)}
                        {ord.paymentTxnId
                          ? ` · ${ord.paymentTxnId}`
                          : ord.trxId
                            ? ` · ${ord.trxId}`
                            : ord.paymentMethod === 'wallet'
                              ? ' · Wallet'
                              : ''}
                        {ord.senderNumber ? ` (${ord.senderNumber})` : ''}
                      </dd>
                    </div>
                    {ord.orderDetails && Object.keys(ord.orderDetails).length > 0 && (
                      <div className="col-span-2 pt-2 mt-1 border-t border-slate-800 space-y-1.5">
                        <p className="text-[10px] font-bold text-[var(--primary-accent-light)] uppercase tracking-wider">
                          Submitted Dynamic Details:
                        </p>
                        {Object.entries(ord.orderDetails).map(([label, val]) => {
                          const isSensitive = /password|secret|code|2fa|pin/i.test(label);
                          const detailKey = `${ord.id}-m-${label}`;
                          return (
                            <div
                              key={label}
                              className="flex items-center justify-between gap-2 text-xs bg-slate-950/80 rounded px-2.5 py-1.5"
                            >
                              <span className="text-slate-400 font-medium">{label}:</span>
                              <div className="flex items-center gap-2">
                                <span className={`font-mono ${isSensitive ? 'text-amber-300' : 'text-slate-200'}`}>
                                  {isSensitive ? '••••••••' : val}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => void handleCopyDetail(val, detailKey)}
                                  className="text-[11px] font-semibold text-[var(--primary-accent-light)] hover:text-white bg-[var(--primary-dark)]/80 px-2 py-0.5 rounded cursor-pointer"
                                >
                                  {copiedKey === detailKey ? 'Copied' : 'Copy'}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </dl>

                  <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-3">
                    <label
                      htmlFor={`mobile-status-${ord.id}`}
                      className="text-xs font-semibold text-slate-400"
                    >
                      Order Status
                    </label>
                    {isRefunded ? (
                      <span
                        className={`px-2.5 py-1 text-xs font-semibold border rounded-lg ${getStatusBadgeClass(
                          'Refunded'
                        )}`}
                      >
                        Refunded
                      </span>
                    ) : (
                      <select
                        id={`mobile-status-${ord.id}`}
                        value={ord.status}
                        disabled={updatingId === ord.id}
                        onChange={(e) =>
                          void handleStatusChange(
                            ord.id,
                            e.target.value as OrderStatus
                          )
                        }
                        className={`px-2.5 py-1.5 text-xs font-semibold border rounded-lg cursor-pointer focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] ${getStatusBadgeClass(
                          ord.status
                        )}`}
                      >
                        {EDITABLE_STATUSES.map((st) => (
                          <option
                            key={st}
                            value={st}
                            className="bg-slate-900 text-slate-100"
                          >
                            {st}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {/* Desktop Data-Dense Dark Table */}
          <div className="hidden lg:block bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl overflow-hidden text-slate-100">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-950/70 border-b border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    <th className="py-3 px-3.5">Order ID</th>
                    <th className="py-3 px-3.5">User</th>
                    <th className="py-3 px-3.5">Game &amp; Package</th>
                    <th className="py-3 px-3.5">Player ID</th>
                    <th className="py-3 px-3.5 text-right">Amount</th>
                    <th className="py-3 px-3.5">Payment / TrxID</th>
                    <th className="py-3 px-3.5">Date</th>
                    <th className="py-3 px-3.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80 text-xs">
                  {pagination.items.map((ord) => {
                    const effectiveStatus = resolveEffectiveOrderStatus(
                      ord,
                      refundedOrderIds
                    );
                    const isRefunded = effectiveStatus === 'Refunded';

                    return (
                      <tr
                        key={ord.id}
                        className="hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-3 px-3.5 font-mono-tabular font-bold text-white whitespace-nowrap">
                          #{ord.orderNumber}
                        </td>
                        <td className="py-3 px-3.5 max-w-[170px]">
                          <p className="font-semibold text-slate-100 truncate">
                            {ord.customerName}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate">
                            {ord.userEmail || ord.userId}
                          </p>
                        </td>
                        <td className="py-3 px-3.5 max-w-[200px]">
                          <p className="font-semibold text-slate-100 truncate">
                            {ord.productTitle}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate">
                            {ord.packageLabel}
                          </p>
                        </td>
                        <td className="py-3 px-3.5 font-mono-tabular font-medium text-slate-200">
                          <div>
                            <span>{ord.playerUid}</span>
                            {ord.zoneId ? ` (${ord.zoneId})` : ''}
                          </div>
                          {ord.orderDetails && Object.keys(ord.orderDetails).length > 0 && (
                            <div className="mt-1.5 pt-1.5 border-t border-slate-800 space-y-1 max-w-xs">
                              {Object.entries(ord.orderDetails).map(([label, val]) => {
                                const isSensitive = /password|secret|code|2fa|pin/i.test(label);
                                const detailKey = `${ord.id}-d-${label}`;
                                return (
                                  <div
                                    key={label}
                                    className="flex items-center justify-between gap-2 text-[11px] bg-slate-950/90 rounded px-2 py-1"
                                  >
                                    <span className="text-slate-400">{label}:</span>
                                    <div className="flex items-center gap-1.5">
                                      <span className={`font-mono ${isSensitive ? 'text-amber-300' : 'text-slate-200'}`}>
                                        {isSensitive ? '••••••••' : val}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => void handleCopyDetail(val, detailKey)}
                                        className="text-[10px] font-semibold text-[var(--primary-accent-light)] hover:text-white bg-[var(--primary-dark)]/80 px-1.5 py-0.5 rounded cursor-pointer"
                                      >
                                        {copiedKey === detailKey ? 'Copied' : 'Copy'}
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3.5 font-mono-tabular text-right whitespace-nowrap">
                          <span className="font-bold text-[var(--primary-accent-light)]">
                            {formatBdt(ord.amountBdt)}
                          </span>
                          {ord.couponCode && (
                            <p className="text-[11px] font-semibold text-emerald-400">
                              {ord.couponCode}
                              {typeof ord.discountBdt === 'number' && ord.discountBdt > 0
                                ? ` (-${formatBdt(ord.discountBdt)})`
                                : ''}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-3.5 whitespace-nowrap">
                          <span className="font-semibold text-slate-200">
                            {formatPaymentMethodLabel(ord.paymentMethod, paymentMethods)}
                          </span>
                          {(ord.paymentTxnId || ord.trxId) && (
                            <p className="font-mono-tabular text-[11px] text-slate-400">
                              {ord.paymentTxnId || ord.trxId}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-3.5 font-mono-tabular text-slate-400 whitespace-nowrap">
                          {formatDateTime(ord.createdAtMs)}
                        </td>
                        <td className="py-3 px-3.5 whitespace-nowrap">
                          {isRefunded ? (
                            <span
                              className={`inline-flex items-center px-2.5 py-1 text-xs font-semibold border rounded-lg ${getStatusBadgeClass(
                                'Refunded'
                              )}`}
                            >
                              Refunded
                            </span>
                          ) : (
                            <>
                              <label
                                htmlFor={`status-select-${ord.id}`}
                                className="sr-only"
                              >
                                Status for order {ord.orderNumber}
                              </label>
                              <select
                                id={`status-select-${ord.id}`}
                                value={ord.status}
                                disabled={updatingId === ord.id}
                                onChange={(e) =>
                                  void handleStatusChange(
                                    ord.id,
                                    e.target.value as OrderStatus
                                  )
                                }
                                className={`px-2.5 py-1.5 text-xs font-semibold border rounded-lg cursor-pointer focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] disabled:opacity-60 ${getStatusBadgeClass(
                                  ord.status
                                )}`}
                              >
                                {EDITABLE_STATUSES.map((st) => (
                                  <option
                                    key={st}
                                    value={st}
                                    className="bg-slate-900 text-slate-100"
                                  >
                                    {st}
                                  </option>
                                ))}
                              </select>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Dark Pagination Bar */}
          <div className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl px-4 py-3 text-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-mono-tabular">
                Showing{' '}
                <strong className="text-white">
                  {pagination.startItem}–{pagination.endItem}
                </strong>{' '}
                of <strong className="text-white">{pagination.totalItems}</strong>{' '}
                orders
              </span>

              <div className="flex items-center gap-1.5">
                <label htmlFor="orders-page-size" className="text-slate-400">
                  Per page
                </label>
                <select
                  id="orders-page-size"
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="px-2 py-1 text-xs font-mono-tabular bg-slate-950 border border-slate-700 text-slate-100 rounded-lg cursor-pointer focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                >
                  {PAGE_SIZE_OPTIONS.map((sz) => (
                    <option key={sz} value={sz}>
                      {sz}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <nav
              aria-label="Orders pagination"
              className="flex flex-wrap items-center gap-1"
            >
              <button
                type="button"
                disabled={pagination.currentPage <= 1}
                onClick={() =>
                  setCurrentPage((p) => Math.max(1, p - 1))
                }
                aria-label="Previous orders page"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Prev</span>
              </button>

              {visiblePageNumbers.map((item) =>
                typeof item === 'number' ? (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setCurrentPage(item)}
                    aria-current={
                      pagination.currentPage === item ? 'page' : undefined
                    }
                    className={`min-w-[32px] px-2.5 py-1.5 text-xs font-mono-tabular font-semibold rounded-lg cursor-pointer transition-colors ${
                      pagination.currentPage === item
                        ? 'bg-[var(--primary-color)] text-white'
                        : 'bg-slate-800/70 hover:bg-slate-700 text-slate-300'
                    }`}
                  >
                    {item}
                  </button>
                ) : (
                  <span
                    key={item}
                    aria-hidden="true"
                    className="px-1.5 text-xs text-slate-500"
                  >
                    ...
                  </span>
                )
              )}

              <button
                type="button"
                disabled={pagination.currentPage >= pagination.totalPages}
                onClick={() =>
                  setCurrentPage((p) =>
                    Math.min(pagination.totalPages, p + 1)
                  )
                }
                aria-label="Next orders page"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </nav>
          </div>
        </>
      )}
    </section>
  );
}
