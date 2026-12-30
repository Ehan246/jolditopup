import { useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  Flame,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import {
  backupDatabaseJson,
  clearTransactionalDataAdmin,
  fullWebsiteResetAdmin,
} from '../../services/adminService';
import type {
  ClearTransactionalDataProgress,
  ClearTransactionalDataSummary,
  FullWebsiteResetProgress,
  FullWebsiteResetSummary,
} from '../../types/store';
import {
  formatClearDataSummary,
  formatResetSummary,
  isDeleteConfirmationValid,
  isResetWebsiteConfirmationValid,
} from '../../utils/adminLogic';

interface AdminDangerZoneSectionProps {
  currentAdminUid: string;
  ordersCount: number;
  depositsCount: number;
  ticketsCount: number;
  refundRequestsCount: number;
  onDataCleared: (summary: ClearTransactionalDataSummary) => void;
  onFullResetCompleted: (summary: FullWebsiteResetSummary) => void;
  onNotifyToast: (message: string) => void;
}

export function AdminDangerZoneSection({
  currentAdminUid,
  ordersCount,
  depositsCount,
  ticketsCount,
  refundRequestsCount,
  onDataCleared,
  onFullResetCompleted,
  onNotifyToast,
}: AdminDangerZoneSectionProps) {
  // Clear Transactional Data states
  const [purgeModalOpen, setPurgeModalOpen] = useState(false);
  const [purgeConfirmInput, setPurgeConfirmInput] = useState('');
  const [isPurging, setIsPurging] = useState(false);
  const [purgeProgress, setPurgeProgress] =
    useState<ClearTransactionalDataProgress | null>(null);
  const [lastPurgeSummary, setLastPurgeSummary] =
    useState<ClearTransactionalDataSummary | null>(null);
  const [purgeError, setPurgeError] = useState<string | null>(null);

  // Full Website Reset states
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetConfirmInput, setResetConfirmInput] = useState('');
  const [reseedChecked, setReseedChecked] = useState(true);
  const [isResetting, setIsResetting] = useState(false);
  const [resetProgress, setResetProgress] =
    useState<FullWebsiteResetProgress | null>(null);
  const [lastResetSummary, setLastResetSummary] =
    useState<FullWebsiteResetSummary | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);

  // Backup downloading state
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [backupError, setBackupError] = useState<string | null>(null);

  const isPurgeConfirmed = isDeleteConfirmationValid(purgeConfirmInput);
  const isResetConfirmed = isResetWebsiteConfirmationValid(resetConfirmInput);

  const handleDownloadBackup = async () => {
    setIsBackingUp(true);
    setBackupError(null);
    try {
      const jsonStr = await backupDatabaseJson(currentAdminUid);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `jolditopup_backup_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      onNotifyToast('Database backup JSON downloaded successfully.');
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Failed to generate database backup JSON.';
      setBackupError(msg);
      onNotifyToast(msg);
    } finally {
      setIsBackingUp(false);
    }
  };

  const handleConfirmPurge = async () => {
    if (!isPurgeConfirmed || isPurging) return;

    setIsPurging(true);
    setPurgeError(null);

    try {
      const summary = await clearTransactionalDataAdmin((prog) => {
        setPurgeProgress(prog);
      }, purgeConfirmInput);

      setLastPurgeSummary(summary);
      onDataCleared(summary);
      const summaryText = formatClearDataSummary(summary);
      onNotifyToast(summaryText);
      setIsPurging(false);
      setPurgeModalOpen(false);
      setPurgeConfirmInput('');
      setPurgeProgress(null);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to purge transactional data.';
      setPurgeError(msg);
      onNotifyToast(msg);
      setIsPurging(false);
    }
  };

  const handleConfirmReset = async () => {
    if (!isResetConfirmed || isResetting) return;

    setIsResetting(true);
    setResetError(null);

    try {
      const summary = await fullWebsiteResetAdmin(
        currentAdminUid,
        { reseed: reseedChecked },
        (prog) => {
          setResetProgress(prog);
        },
        resetConfirmInput
      );

      setLastResetSummary(summary);
      onFullResetCompleted(summary);
      const summaryText = formatResetSummary(summary);
      onNotifyToast(summaryText);
      setIsResetting(false);
      setResetModalOpen(false);
      setResetConfirmInput('');
      setResetProgress(null);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to perform full website reset.';
      setResetError(msg);
      onNotifyToast(msg);
      setIsResetting(false);
    }
  };

  const calculatePurgePercent = () => {
    if (!purgeProgress) return 0;
    return Math.round(
      (purgeProgress.collectionIndex / purgeProgress.totalCollections) * 100
    );
  };

  const calculateResetPercent = () => {
    if (!resetProgress) return 0;
    return Math.round(
      (resetProgress.stepIndex / resetProgress.totalSteps) * 100
    );
  };

  return (
    <section aria-label="Danger Zone" className="space-y-6">
      {/* Section Header */}
      <div>
        <div className="flex items-center gap-2 text-rose-500 font-semibold text-xs tracking-wider uppercase">
          <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>System Maintenance &amp; Reset</span>
        </div>
        <h1 className="font-display text-2xl font-bold text-slate-900 mt-1">
          Danger Zone
        </h1>
        <p className="mt-0.5 text-sm text-slate-600">
          Critical administrative operations. These actions permanently wipe stored data from the live database.
        </p>
      </div>

      {/* Backup Database Option Bar */}
      <div className="rounded-2xl bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark text-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
        <div className="flex items-center gap-3.5">
          <div className="p-3 rounded-xl bg-[var(--primary-dark)]/80 border border-[var(--primary-border)]/50 text-[var(--primary-accent-light)] shrink-0">
            <Download className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-sm font-bold text-white">
              Download Database Backup (JSON)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Export all store records, user accounts, and site settings into a secure JSON file before resetting or purging.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleDownloadBackup()}
          disabled={isBackingUp || isPurging || isResetting}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] disabled:opacity-50 text-white font-bold text-xs shadow-md transition-all cursor-pointer shrink-0"
        >
          {isBackingUp ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>Generating Backup...</span>
            </>
          ) : (
            <>
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Download Backup JSON</span>
            </>
          )}
        </button>
      </div>

      {backupError && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-rose-950/60 border border-rose-500/60 text-rose-200 flex items-start justify-between gap-3 text-xs sm:text-sm"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{backupError}</span>
          </div>
          <button
            type="button"
            onClick={() => setBackupError(null)}
            className="text-rose-400 hover:text-white cursor-pointer shrink-0"
            aria-label="Dismiss backup error"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Completion Summary Cards */}
      {lastPurgeSummary && (
        <div
          role="status"
          aria-live="polite"
          className="p-5 rounded-2xl bg-emerald-950/40 border border-emerald-500/40 text-emerald-200 space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="font-display text-base font-bold text-white flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-400" aria-hidden="true" />
              <span>Transactional Data Purged Successfully</span>
            </span>
            <button
              type="button"
              onClick={() => setLastPurgeSummary(null)}
              className="text-emerald-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <p className="text-sm text-emerald-300">
            {formatClearDataSummary(lastPurgeSummary)}
          </p>
        </div>
      )}

      {lastResetSummary && (
        <div
          role="status"
          aria-live="polite"
          className="p-5 rounded-2xl bg-rose-950/40 border border-rose-500/40 text-rose-200 space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="font-display text-base font-bold text-white flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-rose-400" aria-hidden="true" />
              <span>Full Website Reset Completed</span>
            </span>
            <button
              type="button"
              onClick={() => setLastResetSummary(null)}
              className="text-rose-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <p className="text-sm text-rose-300">
            {formatResetSummary(lastResetSummary)}
          </p>
        </div>
      )}

      {/* Card 1: Clear Transactional Data */}
      <div className="rounded-2xl bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark text-slate-200 p-6 space-y-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
          <div className="flex items-start gap-3.5">
            <div className="p-3 rounded-xl bg-amber-950/80 border border-amber-700/50 text-amber-400 shrink-0">
              <Trash2 className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Clear Transactional Data
              </h2>
              <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-2xl leading-relaxed">
                Purge operational records (<code className="text-amber-300">orders</code>, <code className="text-amber-300">deposits</code>, <code className="text-amber-300">recentFeed</code>, <code className="text-amber-300">tickets</code>, <code className="text-amber-300">refundRequests</code>, <code className="text-amber-300">couponUsages</code>, <code className="text-amber-300">paymentTransactions</code>, <code className="text-amber-300">paymentWebhooks</code>, <code className="text-amber-300">counters</code>, <code className="text-amber-300">carts</code>) while preserving user accounts, catalog games, and site settings.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setPurgeConfirmInput('');
              setPurgeError(null);
              setPurgeModalOpen(true);
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs shadow-md transition-all cursor-pointer shrink-0"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            <span>Clear Transactional Data</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700/60 flex items-center justify-between">
            <span className="text-slate-300">Orders:</span>
            <span className="font-mono-tabular font-bold text-white text-sm">{ordersCount}</span>
          </div>
          <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700/60 flex items-center justify-between">
            <span className="text-slate-300">Deposits:</span>
            <span className="font-mono-tabular font-bold text-white text-sm">{depositsCount}</span>
          </div>
          <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700/60 flex items-center justify-between">
            <span className="text-slate-300">Support Tickets:</span>
            <span className="font-mono-tabular font-bold text-white text-sm">{ticketsCount}</span>
          </div>
          <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700/60 flex items-center justify-between">
            <span className="text-slate-300">Refund Requests:</span>
            <span className="font-mono-tabular font-bold text-white text-sm">{refundRequestsCount}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-amber-950/20 border border-amber-800/40 space-y-1.5">
            <div className="font-bold text-amber-300 flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Collections Permanently Deleted</span>
            </div>
            <p className="text-slate-400 leading-relaxed">
              <code className="text-amber-200">orders</code>, <code className="text-amber-200">deposits</code>, <code className="text-amber-200">recentFeed</code>, <code className="text-amber-200">tickets</code>, <code className="text-amber-200">refundRequests</code>, <code className="text-amber-200">couponUsages</code>, <code className="text-amber-200">paymentTransactions</code>, <code className="text-amber-200">paymentWebhooks</code>, <code className="text-amber-200">counters</code>, <code className="text-amber-200">carts</code>
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-emerald-950/20 border border-emerald-800/40 space-y-1.5">
            <div className="font-bold text-emerald-300 flex items-center gap-1.5">
              <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Preserved Data (NOT Deleted)</span>
            </div>
            <p className="text-slate-400 leading-relaxed">
              <code className="text-emerald-200">users</code>, <code className="text-emerald-200">catalogProducts</code>, <code className="text-emerald-200">siteSettings</code>, <code className="text-emerald-200">coupons</code>, <code className="text-emerald-200">adminAuditLogs</code>, and live CMS settings
            </p>
          </div>
        </div>
      </div>

      {/* Card 2: Full Website Reset */}
      <div className="rounded-2xl bg-[var(--card-bg-dark)] border-2 border-rose-900/70 glass-card-dark text-slate-200 p-6 space-y-5 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-rose-900/40 pb-5">
          <div className="flex items-start gap-3.5">
            <div className="p-3 rounded-xl bg-rose-950/90 border border-rose-700/60 text-rose-400 shrink-0">
              <Flame className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <span>Full Website Reset</span>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-rose-900/80 text-rose-300 border border-rose-700">
                  Extreme Danger
                </span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-2xl leading-relaxed">
                Wipe EVERYTHING across the store database. Deletes all orders, deposits, coupons, catalog products, and user accounts (except your admin account).
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setResetConfirmInput('');
              setResetError(null);
              setReseedChecked(true);
              setResetModalOpen(true);
            }}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm shadow-lg shadow-rose-950 transition-all cursor-pointer shrink-0 border border-rose-500"
          >
            <Flame className="w-4 h-4" aria-hidden="true" />
            <span>Full Website Reset...</span>
          </button>
        </div>

        <div className="p-4 rounded-xl bg-rose-950/20 border border-rose-900/40 text-xs text-slate-300 space-y-2">
          <div className="font-bold text-rose-400 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>What happens during a Full Website Reset:</span>
          </div>
          <ul className="list-disc list-inside space-y-1 text-slate-300">
            <li>Deletes all documents in <code className="font-mono text-rose-300">orders</code>, <code className="font-mono text-rose-300">deposits</code>, <code className="font-mono text-rose-300">recentFeed</code>, <code className="font-mono text-rose-300">tickets</code>, <code className="font-mono text-rose-300">refundRequests</code>, <code className="font-mono text-rose-300">couponUsages</code>, <code className="font-mono text-rose-300">paymentTransactions</code>, <code className="font-mono text-rose-300">paymentWebhooks</code>, <code className="font-mono text-rose-300">counters</code>, <code className="font-mono text-rose-300">carts</code>, <code className="font-mono text-rose-300">coupons</code>, <code className="font-mono text-rose-300">catalogProducts</code>, <code className="font-mono text-rose-300">siteSettings</code>, and <code className="font-mono text-rose-300">adminAuditLogs</code>.</li>
            <li>Deletes all user documents in <code className="font-mono text-rose-300">users</code> and <code className="font-mono text-rose-300">admins</code> <strong className="text-white">except your admin profile</strong> (<code className="font-mono text-xs">{currentAdminUid}</code>).</li>
            <li>Clears live catalog games, banners, and site settings while preserving your active admin access.</li>
            <li>Optionally re-seeds default games, categories, banners, and all site settings so the site is instantly usable.</li>
          </ul>
        </div>
      </div>

      {/* Modal 1: Clear Transactional Data Confirmation */}
      {purgeModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs animate-in fade-in duration-200"
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[var(--card-bg-dark)] border border-amber-500/60 glass-modal-dark text-white p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <h3 className="font-display text-lg font-bold text-white">
                Clear Transactional Data
              </h3>
              {!isPurging && (
                <button
                  type="button"
                  onClick={() => setPurgeModalOpen(false)}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              )}
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              This will permanently delete all orders, deposits, and related operational data. Type <strong className="text-amber-400 font-mono">DELETE</strong> to confirm.
            </p>

            {purgeError && (
              <div className="p-3 rounded-xl bg-rose-950 border border-rose-600 text-xs text-rose-300">
                {purgeError}
              </div>
            )}

            {!isPurging && (
              <input
                type="text"
                autoFocus
                value={purgeConfirmInput}
                onChange={(e) => setPurgeConfirmInput(e.target.value)}
                placeholder="Type DELETE"
                className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-amber-500 text-white font-mono text-sm outline-hidden"
              />
            )}

            {isPurging && (
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="flex items-center gap-2 text-amber-400">
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>{purgeProgress?.message || 'Purging...'}</span>
                  </span>
                  <span className="font-mono text-white">{calculatePurgePercent()}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-amber-500 transition-all duration-300"
                    style={{ width: `${calculatePurgePercent()}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setPurgeModalOpen(false)}
                disabled={isPurging}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-semibold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmPurge()}
                disabled={!isPurgeConfirmed || isPurging}
                className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white font-bold text-xs cursor-pointer"
              >
                {isPurging ? 'Purging...' : 'Confirm Purge'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Full Website Reset Strong Confirmation */}
      {resetModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-xs animate-in fade-in duration-200"
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-[var(--card-bg-dark)] border-2 border-rose-600 glass-modal-dark text-white p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-rose-950 border border-rose-700 text-rose-400">
                  <AlertOctagon className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-display text-lg font-bold text-white">
                    Full Website Reset
                  </h3>
                  <p className="text-xs text-rose-400 font-semibold">
                    Destructive Action — All Data Wiped
                  </p>
                </div>
              </div>
              {!isResetting && (
                <button
                  type="button"
                  onClick={() => setResetModalOpen(false)}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>

            <div className="p-4 rounded-xl bg-rose-950/60 border border-rose-800 text-rose-200 text-xs sm:text-sm space-y-2">
              <p className="font-semibold leading-relaxed">
                This will reset the entire website. Type <strong className="text-white font-mono bg-rose-900 px-1.5 py-0.5 rounded border border-rose-700">RESET WEBSITE</strong> to confirm.
              </p>
              <p className="text-[11px] text-rose-300 leading-relaxed">
                Your admin profile (<code className="font-mono text-white">{currentAdminUid}</code>) will be preserved so you stay logged in. All other users, orders, deposits, coupons, and games will be wiped.
              </p>
            </div>

            {/* Reseed Option Checkbox */}
            {!isResetting && (
              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer text-xs font-semibold text-slate-200">
                <input
                  type="checkbox"
                  checked={reseedChecked}
                  onChange={(e) => setReseedChecked(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-700 text-rose-600 focus:ring-rose-500 bg-slate-900"
                />
                <span>Automatically re-seed default games, categories &amp; banners after reset</span>
              </label>
            )}

            {resetError && (
              <div className="p-3 rounded-xl bg-rose-950 border border-rose-600 text-xs text-rose-300">
                {resetError}
              </div>
            )}

            {!isResetting && (
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">
                  Type <span className="text-white font-mono font-bold">RESET WEBSITE</span> to confirm:
                </label>
                <input
                  type="text"
                  autoFocus
                  value={resetConfirmInput}
                  onChange={(e) => setResetConfirmInput(e.target.value)}
                  placeholder="Type RESET WEBSITE"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-rose-500 text-white font-mono text-sm tracking-wider outline-hidden"
                />
              </div>
            )}

            {isResetting && (
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="flex items-center gap-2 text-rose-400">
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>{resetProgress?.message || 'Resetting website...'}</span>
                  </span>
                  <span className="font-mono font-bold text-white">{calculateResetPercent()}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-rose-600 transition-all duration-300"
                    style={{ width: `${calculateResetPercent()}%` }}
                  />
                </div>
                {resetProgress && (
                  <p className="text-[11px] text-slate-400 text-center font-mono">
                    Step {resetProgress.stepIndex} of {resetProgress.totalSteps} &bull; {resetProgress.taskLabel}
                  </p>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setResetModalOpen(false)}
                disabled={isResetting}
                className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 font-semibold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmReset()}
                disabled={!isResetConfirmed || isResetting}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold text-xs shadow-md shadow-rose-950 cursor-pointer"
              >
                {isResetting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Resetting Website...</span>
                  </>
                ) : (
                  <>
                    <Flame className="w-3.5 h-3.5" />
                    <span>Reset Entire Website</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
