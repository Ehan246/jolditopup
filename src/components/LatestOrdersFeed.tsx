import type { FeedItem, OrderStatus } from '../types/store';
import { formatBdt, resolveFeedCustomerAlias, selectLatestFeedItems } from '../utils/orderLogic';
import { SkeletonRow } from './Skeletons';

interface LatestOrdersFeedProps {
  items: FeedItem[];
  loading?: boolean;
}

function getFeedStatusClass(status: OrderStatus): string {
  switch (status) {
    case 'Completed':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35';
    case 'Paid':
      return 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35';
    case 'Processing':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/35';
    case 'Failed':
    case 'Cancelled':
      return 'bg-rose-500/15 text-rose-300 border-rose-500/35';
    case 'Pending':
    default:
      return 'bg-slate-800/80 text-slate-300 border-slate-700';
  }
}

export function LatestOrdersFeed({
  items,
  loading = false,
}: LatestOrdersFeedProps) {
  const latestItems = selectLatestFeedItems(items, 10);

  return (
    <section
      aria-label="Latest Orders"
      className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-5 sm:p-6 text-slate-100"
    >
      <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 pb-4 border-b border-[var(--card-border-dark)]">
        <div>
          <h2 className="font-display text-xl font-extrabold uppercase tracking-wide text-white">
            Latest Orders
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            সাম্প্রতিক অর্ডার ও বর্তমান স্ট্যাটাস · Live order status
          </p>
        </div>
        <span className="text-xs font-medium text-slate-400">
          Recent Orders
        </span>
      </div>

      {loading ? (
        <div
          role="status"
          aria-live="polite"
          aria-busy="true"
          className="mt-4 bg-[var(--page-bg-dark)]/70 border border-[var(--card-border-dark)] rounded-xl p-3 space-y-2.5"
        >
          <span className="sr-only">Loading latest orders...</span>
          {Array.from({ length: 5 }).map((_, idx) => (
            <SkeletonRow key={idx} variant="feed" />
          ))}
        </div>
      ) : latestItems.length === 0 ? (
        <p className="py-6 text-center text-xs text-slate-400">
          এখনো কোনো সাম্প্রতিক অর্ডার নেই · No recent orders yet.
        </p>
      ) : (
        <ul className="divide-y divide-[var(--card-border-dark)]/70">
          {latestItems.map((item) => {
            const displayName = resolveFeedCustomerAlias(item.customerAlias);
            const initials = displayName
              .split(/\s+/)
              .map((part) => part.replace(/[^a-zA-Z0-9\u0980-\u09FF]/g, ''))
              .filter(Boolean)
              .slice(0, 2)
              .map((part) => part[0]?.toUpperCase() ?? '')
              .join('');

            return (
              <li
                key={item.id}
                className="py-3 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    aria-hidden="true"
                    className="w-9 h-9 rounded-full bg-[var(--primary-color)]/20 border border-[var(--primary-border)]/50 text-[var(--primary-accent-light)] text-xs font-bold flex items-center justify-center shrink-0"
                  >
                    {initials || 'JT'}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">
                      {displayName}
                    </p>
                    <p className="text-xs text-slate-400 truncate">
                      {item.packageLabel} ·{' '}
                      <span className="font-mono-tabular font-semibold text-slate-200">
                        {formatBdt(item.amountBdt)}
                      </span>
                    </p>
                  </div>
                </div>

                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-xs font-semibold whitespace-nowrap shrink-0 ${getFeedStatusClass(
                    item.status
                  )}`}
                >
                  {item.status}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
