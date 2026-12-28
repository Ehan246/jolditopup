import { Wrench } from 'lucide-react';

interface MaintenanceStatusBannerProps {
  enabled: boolean;
  disabling?: boolean;
  onQuickDisable: () => void;
}

export function MaintenanceStatusBanner({
  enabled,
  disabling = false,
  onQuickDisable,
}: MaintenanceStatusBannerProps) {
  if (!enabled) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-amber-950/90 border border-amber-500/50 text-amber-50 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <Wrench
          className="w-4 h-4 text-amber-400 shrink-0"
          aria-hidden="true"
        />
        <div className="min-w-0">
          <p className="text-xs sm:text-sm font-bold text-white">
            Maintenance Mode is ON
          </p>
          <p className="text-xs text-amber-200/90 truncate">
            Non-admin visitors currently see the maintenance page across all storefront routes.
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onQuickDisable}
        disabled={disabling}
        aria-label="Turn Maintenance Mode OFF"
        className="px-3.5 py-1.5 bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 text-xs font-extrabold rounded-lg cursor-pointer shrink-0 transition-colors"
      >
        {disabling ? 'Turning OFF...' : 'OFF'}
      </button>
    </div>
  );
}
