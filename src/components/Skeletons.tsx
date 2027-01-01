interface SkeletonBannerProps {
  className?: string;
}

export function SkeletonBanner({ className = '' }: SkeletonBannerProps) {
  return (
    <section
      aria-label="Loading featured promotions"
      aria-busy="true"
      className={`relative rounded-2xl overflow-hidden bg-[var(--card-bg-dark)] border theme-skeleton-border glass-card-dark aspect-[16/5] min-h-[124px] sm:aspect-auto sm:min-h-0 sm:h-[280px] md:h-[340px] lg:h-[400px] px-6 sm:px-16 lg:px-20 flex flex-col justify-center ${className}`}
    >
      <div className="max-w-xl space-y-3.5">
        <div className="h-3.5 w-36 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
        <div className="space-y-2">
          <div className="h-7 sm:h-9 w-4/5 rounded-lg theme-skeleton animate-pulse motion-reduce:animate-none" />
          <div className="h-7 sm:h-9 w-3/5 rounded-lg theme-skeleton animate-pulse motion-reduce:animate-none" />
        </div>
        <div className="space-y-1.5 pt-1">
          <div className="h-3.5 w-full rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
          <div className="h-3.5 w-2/3 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
        </div>
        <div className="pt-2">
          <div className="h-10 w-36 rounded-lg theme-skeleton animate-pulse motion-reduce:animate-none" />
        </div>
      </div>

      <div
        aria-hidden="true"
        className="absolute bottom-4 left-6 sm:left-10 flex items-center gap-1.5"
      >
        <div className="h-2 w-7 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
        <div className="h-2 w-2 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
        <div className="h-2 w-2 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
      </div>
    </section>
  );
}

interface SkeletonCardProps {
  variant?: 'game' | 'package';
  className?: string;
}

export function SkeletonCard({
  variant = 'game',
  className = '',
}: SkeletonCardProps) {
  if (variant === 'package') {
    return (
      <div
        aria-hidden="true"
        className={`p-3.5 rounded-xl bg-[var(--card-bg-dark)] border theme-skeleton-border glass-card-dark space-y-2.5 ${className}`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <div className="w-7 h-7 rounded-md theme-skeleton animate-pulse motion-reduce:animate-none shrink-0" />
            <div className="h-4 w-3/4 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
          </div>
          <div className="w-4 h-4 rounded theme-skeleton animate-pulse motion-reduce:animate-none shrink-0" />
        </div>
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <div className="h-4 w-20 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
          <div className="h-3 w-12 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
        </div>
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`w-full bg-[var(--card-bg-dark)] border theme-skeleton-border glass-card-dark rounded-2xl p-4 flex items-center gap-4 ${className}`}
    >
      <div className="w-28 h-28 rounded-xl theme-skeleton animate-pulse motion-reduce:animate-none shrink-0" />
      <div className="min-w-0 flex-1 flex flex-col justify-between self-stretch py-0.5 gap-3">
        <div className="space-y-2">
          <div className="h-4 w-4/5 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
          <div className="h-6 w-28 rounded-md theme-skeleton animate-pulse motion-reduce:animate-none" />
        </div>
        <div className="flex items-center justify-end">
          <div className="h-7 w-24 rounded-lg theme-skeleton animate-pulse motion-reduce:animate-none" />
        </div>
      </div>
    </div>
  );
}

interface SkeletonRowProps {
  variant?: 'feed' | 'order-card' | 'table';
  columns?: number;
  className?: string;
}

const TABLE_CELL_WIDTHS = [
  'w-20',
  'w-28',
  'w-32',
  'w-24',
  'w-16',
  'w-24',
  'w-20',
  'w-24',
];

export function SkeletonRow({
  variant = 'feed',
  columns = 7,
  className = '',
}: SkeletonRowProps) {
  if (variant === 'table') {
    return (
      <tr aria-hidden="true" className={`border-b theme-skeleton-border ${className}`}>
        {Array.from({ length: columns }).map((_, idx) => {
          const widthClass = TABLE_CELL_WIDTHS[idx % TABLE_CELL_WIDTHS.length];
          const isNumericCol = idx === 4;
          return (
            <td key={idx} className="py-3.5 px-3.5">
              <div
                className={`h-3.5 rounded theme-skeleton animate-pulse motion-reduce:animate-none ${widthClass} ${
                  isNumericCol ? 'ml-auto' : ''
                }`}
              />
            </td>
          );
        })}
      </tr>
    );
  }

  if (variant === 'order-card') {
    return (
      <div
        aria-hidden="true"
        className={`bg-[var(--card-bg-dark)] border theme-skeleton-border glass-card-dark rounded-2xl p-4 space-y-3 ${className}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-2 flex-1 min-w-0">
            <div className="h-3 w-24 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
            <div className="h-4 w-44 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
            <div className="h-3 w-32 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
          </div>
          <div className="space-y-2 shrink-0 flex flex-col items-end">
            <div className="h-4 w-16 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
            <div className="h-3.5 w-20 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
          </div>
        </div>
        <div className="h-3 w-40 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
        <div className="pt-2.5 border-t theme-skeleton-border flex items-center justify-between gap-3">
          <div className="h-4 w-16 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
          <div className="h-7 w-24 rounded-lg theme-skeleton animate-pulse motion-reduce:animate-none" />
        </div>
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`py-3 px-3.5 rounded-xl bg-[var(--card-bg-dark)] border theme-skeleton-border glass-card-dark flex items-center justify-between gap-4 ${className}`}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <div className="w-9 h-9 rounded-lg theme-skeleton animate-pulse motion-reduce:animate-none shrink-0" />
        <div className="space-y-2 flex-1 min-w-0">
          <div className="h-3.5 w-32 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
          <div className="h-3 w-48 max-w-full rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
        </div>
      </div>
      <div className="h-6 w-20 rounded-md theme-skeleton animate-pulse motion-reduce:animate-none shrink-0" />
    </div>
  );
}

export function StorefrontLoadingSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      data-testid="storefront-loading-skeleton"
      className="min-h-screen w-full theme-page-dark bg-[var(--page-bg-dark)] text-[var(--text-primary-dark)] flex flex-col"
    >
      <span className="sr-only">Checking site availability and loading catalog...</span>

      {/* Top navigation skeleton */}
      <header className="border-b theme-skeleton-border bg-[var(--navbar-bg-dark)] glass-navbar-dark">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl theme-skeleton animate-pulse motion-reduce:animate-none" />
            <div className="h-5 w-28 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
          </div>
          <div className="hidden md:flex items-center gap-3">
            <div className="h-4 w-16 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
            <div className="h-4 w-20 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
            <div className="h-4 w-16 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
          </div>
          <div className="flex items-center gap-2">
            <div className="h-9 w-24 rounded-lg theme-skeleton animate-pulse motion-reduce:animate-none" />
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto w-full px-0 sm:px-6 pt-2.5 pb-6 sm:py-8 space-y-6 sm:space-y-8">
        <SkeletonBanner />

        <div className="px-4 sm:px-0 space-y-8">
        {/* Filter & Search bar skeleton */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-hidden">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="h-9 w-24 rounded-lg theme-skeleton animate-pulse motion-reduce:animate-none shrink-0"
              />
            ))}
          </div>
          <div className="h-9 w-full md:w-72 rounded-lg theme-skeleton animate-pulse motion-reduce:animate-none shrink-0" />
        </div>

        {/* Game grid skeleton */}
        <section aria-label="Loading games catalog" className="space-y-4">
          <div className="flex items-center justify-between border-b theme-skeleton-border pb-2.5">
            <div className="h-6 w-48 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
            <div className="h-4 w-20 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, idx) => (
              <SkeletonCard key={idx} variant="game" />
            ))}
          </div>
        </section>

        {/* Latest Orders skeleton */}
        <section
          aria-label="Loading latest orders"
          className="bg-[var(--card-bg-dark)] border theme-skeleton-border glass-card-dark rounded-2xl p-5 sm:p-6 space-y-3"
        >
          <div className="space-y-1.5 pb-3 border-b theme-skeleton-border">
            <div className="h-5 w-36 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
            <div className="h-3.5 w-60 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
          </div>
          <div className="space-y-2.5">
            {Array.from({ length: 5 }).map((_, idx) => (
              <SkeletonRow key={idx} variant="feed" />
            ))}
          </div>
        </section>
        </div>
      </main>
    </div>
  );
}

export function SkeletonCategoryBar({ count = 7 }: { count?: number }) {
  const widths = ['w-24', 'w-28', 'w-20', 'w-24', 'w-32', 'w-28', 'w-28'];
  return (
    <div
      role="status"
      aria-label="Loading product categories"
      aria-busy="true"
      className="flex flex-nowrap items-center gap-2 overflow-x-auto no-scrollbar min-w-0 w-full pb-1 md:pb-0"
    >
      <span className="sr-only">Loading product categories...</span>
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className={`h-10 ${widths[idx % widths.length]} rounded-full theme-skeleton border theme-skeleton-border animate-pulse motion-reduce:animate-none shrink-0`}
        />
      ))}
    </div>
  );
}

export function AdminSectionLoadingSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      data-testid="admin-section-loading-skeleton"
      className="bg-[var(--card-bg)] border theme-skeleton-border glass-card rounded-2xl p-5 sm:p-6 space-y-5"
    >
      <span className="sr-only">Loading admin panel data...</span>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b theme-skeleton-border">
        <div className="space-y-2">
          <div className="h-6 w-48 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
          <div className="h-3.5 w-64 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
        </div>
        <div className="h-9 w-32 rounded-xl theme-skeleton animate-pulse motion-reduce:animate-none" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div
            key={idx}
            className="p-4 rounded-xl bg-[var(--surface-subtle)] border theme-skeleton-border space-y-2"
          >
            <div className="h-3 w-24 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
            <div className="h-6 w-20 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
          </div>
        ))}
      </div>

      <div className="space-y-2.5">
        {Array.from({ length: 4 }).map((_, idx) => (
          <SkeletonRow key={idx} variant="feed" />
        ))}
      </div>
    </div>
  );
}

export function SkeletonPaymentGrid({ count = 6 }: { count?: number }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label="Loading payment options"
      data-testid="payment-methods-skeleton"
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
    >
      <span className="sr-only">Loading payment methods...</span>
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          aria-hidden="true"
          className="p-3.5 rounded-xl border theme-skeleton-border bg-[var(--page-bg-dark)] space-y-2.5"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg theme-skeleton animate-pulse motion-reduce:animate-none shrink-0" />
            <div className="space-y-1.5 flex-1 min-w-0">
              <div className="h-3.5 w-24 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
              <div className="h-2.5 w-32 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
            </div>
          </div>
          <div className="h-2.5 w-4/5 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonDepositMethodGrid({ count = 6 }: { count?: number }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label="Loading deposit methods"
      data-testid="deposit-methods-skeleton"
      className="grid grid-cols-2 md:grid-cols-3 gap-3"
    >
      <span className="sr-only">Loading deposit methods...</span>
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          aria-hidden="true"
          className="p-4 rounded-xl border theme-skeleton-border bg-[var(--page-bg-dark)] flex flex-col justify-between gap-2.5"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg theme-skeleton animate-pulse motion-reduce:animate-none shrink-0" />
            <div className="h-4 w-24 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
          </div>
          <div className="space-y-1.5">
            <div className="h-2.5 w-full rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
            <div className="h-2.5 w-3/4 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
          </div>
        </div>
      ))}
    </div>
  );
}
