import { useState } from 'react';
import {
  CheckCircle2,
  Edit2,
  Loader2,
  Plus,
  Tag,
  TicketPercent,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteCouponAdmin,
  saveCouponAdmin,
  toggleCouponActiveAdmin,
} from '../../services/couponService';
import type { CouponDiscountType, CouponRecord } from '../../types/store';
import {
  formatCouponValueSummary,
  isCouponExpired,
  normalizeCouponCodeInput,
  validateAdminCouponDraft,
  type AdminCouponDraftInput,
} from '../../utils/couponLogic';
import { formatBdt } from '../../utils/orderLogic';

interface AdminCouponsSectionProps {
  coupons: CouponRecord[];
  loading?: boolean;
  onCouponSaved?: (saved: CouponRecord, isEdit: boolean) => void;
  onCouponDeleted?: (couponId: string) => void;
  onCouponToggled?: (couponId: string, active: boolean) => void;
  onNotifyToast?: (message: string) => void;
}

interface CouponFormState {
  code: string;
  type: CouponDiscountType;
  value: string;
  minOrderAmount: string;
  maxDiscount: string;
  expiryDate: string;
  usageLimit: string;
  perUserLimit: string;
  active: boolean;
}

function createEmptyFormState(): CouponFormState {
  return {
    code: '',
    type: 'percent',
    value: '10',
    minOrderAmount: '0',
    maxDiscount: '',
    expiryDate: '',
    usageLimit: '',
    perUserLimit: '1',
    active: true,
  };
}

function couponToFormState(coupon: CouponRecord): CouponFormState {
  return {
    code: coupon.code,
    type: coupon.type,
    value: String(coupon.value),
    minOrderAmount: String(coupon.minOrderAmount ?? 0),
    maxDiscount: coupon.maxDiscount ? String(coupon.maxDiscount) : '',
    expiryDate: coupon.expiryDate ?? '',
    usageLimit: coupon.usageLimit ? String(coupon.usageLimit) : '',
    perUserLimit: String(coupon.perUserLimit ?? 1),
    active: coupon.active,
  };
}

function formatExpiryLabel(expiryDate?: string): string {
  if (!expiryDate) return 'No expiry';
  const parsed = Date.parse(expiryDate);
  if (!Number.isFinite(parsed)) return expiryDate;
  return new Date(parsed).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function AdminCouponsSection({
  coupons,
  loading = false,
  onCouponSaved,
  onCouponDeleted,
  onCouponToggled,
  onNotifyToast,
}: AdminCouponsSectionProps) {
  const [formOpen, setFormOpen] = useState<boolean>(false);
  const [editingCoupon, setEditingCoupon] = useState<CouponRecord | null>(null);
  const [form, setForm] = useState<CouponFormState>(() => createEmptyFormState());
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const openCreateForm = () => {
    setEditingCoupon(null);
    setForm(createEmptyFormState());
    setFormError(null);
    setFormOpen(true);
  };

  const openEditForm = (coupon: CouponRecord) => {
    setEditingCoupon(coupon);
    setForm(couponToFormState(coupon));
    setFormError(null);
    setFormOpen(true);
  };

  const closeForm = () => {
    if (saving) return;
    setFormOpen(false);
    setEditingCoupon(null);
    setFormError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const draft: AdminCouponDraftInput = {
      code: editingCoupon ? editingCoupon.code : form.code,
      type: form.type,
      value: Number(form.value),
      minOrderAmount: Number(form.minOrderAmount || 0),
      maxDiscount: form.maxDiscount.trim() ? Number(form.maxDiscount) : undefined,
      expiryDate: form.expiryDate.trim() || undefined,
      usageLimit: form.usageLimit.trim() ? Number(form.usageLimit) : undefined,
      perUserLimit: Number(form.perUserLimit || 1),
      active: form.active,
    };

    const validation = validateAdminCouponDraft(
      draft,
      coupons,
      editingCoupon?.id ?? null
    );
    if (!validation.valid) {
      setFormError(validation.error ?? 'Check coupon fields.');
      return;
    }

    setSaving(true);
    try {
      const saved = await saveCouponAdmin(draft, editingCoupon);
      onCouponSaved?.(saved, Boolean(editingCoupon));
      onNotifyToast?.(
        editingCoupon
          ? `Coupon "${saved.code}" updated.`
          : `Coupon "${saved.code}" created.`
      );
      setFormOpen(false);
      setEditingCoupon(null);
      setForm(createEmptyFormState());
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to save coupon.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (coupon: CouponRecord) => {
    const nextActive = !coupon.active;
    setBusyId(coupon.id);
    try {
      await toggleCouponActiveAdmin(coupon.id, nextActive);
      onCouponToggled?.(coupon.id, nextActive);
      onNotifyToast?.(
        `Coupon "${coupon.code}" turned ${nextActive ? 'ON' : 'OFF'}.`
      );
    } catch (err) {
      onNotifyToast?.(
        err instanceof Error ? err.message : 'Unable to update coupon status.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (coupon: CouponRecord) => {
    setBusyId(coupon.id);
    try {
      await deleteCouponAdmin(coupon.id);
      onCouponDeleted?.(coupon.id);
      onNotifyToast?.(`Coupon "${coupon.code}" deleted.`);
      setConfirmDeleteId(null);
    } catch (err) {
      onNotifyToast?.(
        err instanceof Error ? err.message : 'Unable to delete coupon.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const activeCount = coupons.filter((c) => c.active && !isCouponExpired(c.expiryDate)).length;
  const totalRedemptions = coupons.reduce((sum, c) => sum + c.usedCount, 0);

  return (
    <section
      aria-label="Coupon Management"
      data-testid="admin-coupons-section"
      className="space-y-4"
    >
      {/* Header Card */}
      <div className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-4 sm:p-5 text-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-white inline-flex items-center gap-2">
            <TicketPercent className="w-5 h-5 text-[var(--primary-accent-light)]" aria-hidden="true" />
            <span>Coupon Management</span>
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-400">
            Create and control promo codes in Firestore ·{' '}
            <span className="font-mono-tabular text-slate-200">{activeCount}</span> active ·{' '}
            <span className="font-mono-tabular text-slate-200">{totalRedemptions}</span> total redemptions
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateForm}
          data-testid="admin-add-coupon-btn"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-white text-xs sm:text-sm font-semibold rounded-xl transition-colors cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Add Coupon</span>
        </button>
      </div>

      {/* Add / Edit Form Panel */}
      {formOpen && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
          data-testid="admin-coupon-form"
          className="bg-[var(--card-bg-dark)] border border-[var(--primary-border)]/40 glass-card-dark rounded-2xl p-5 space-y-4 text-slate-100 shadow-lg"
        >
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h2 className="font-display text-base sm:text-lg font-bold text-white">
              {editingCoupon ? `Edit Coupon (${editingCoupon.code})` : 'Create New Coupon'}
            </h2>
            <button
              type="button"
              disabled={saving}
              onClick={closeForm}
              aria-label="Close coupon form"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {formError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-950/80 border border-rose-800 text-xs font-medium text-rose-200"
            >
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* Code */}
            <div>
              <label
                htmlFor="admin-coupon-code"
                className="block text-xs font-medium text-slate-300 mb-1"
              >
                Coupon Code *
              </label>
              <input
                id="admin-coupon-code"
                type="text"
                required
                disabled={Boolean(editingCoupon) || saving}
                maxLength={32}
                value={form.code}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    code: normalizeCouponCodeInput(e.target.value),
                  }))
                }
                placeholder="WELCOME10"
                className="w-full px-3 py-2 text-sm font-mono-tabular uppercase bg-slate-950 border border-slate-700 rounded-xl text-white placeholder:text-slate-500 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
              {editingCoupon && (
                <p className="mt-1 text-[11px] text-slate-400">
                  Code is locked on edit to preserve usage records.
                </p>
              )}
            </div>

            {/* Discount Type */}
            <div>
              <label
                htmlFor="admin-coupon-type"
                className="block text-xs font-medium text-slate-300 mb-1"
              >
                Discount Type *
              </label>
              <select
                id="admin-coupon-type"
                disabled={saving}
                value={form.type}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    type: e.target.value === 'fixed' ? 'fixed' : 'percent',
                  }))
                }
                className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-700 rounded-xl text-white cursor-pointer focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              >
                <option value="percent">Percentage (%)</option>
                <option value="fixed">Fixed BDT (৳)</option>
              </select>
            </div>

            {/* Discount Value */}
            <div>
              <label
                htmlFor="admin-coupon-value"
                className="block text-xs font-medium text-slate-300 mb-1"
              >
                {form.type === 'percent'
                  ? 'Discount Value (%) *'
                  : 'Discount Amount (BDT) *'}
              </label>
              <input
                id="admin-coupon-value"
                type="number"
                min={1}
                max={form.type === 'percent' ? 100 : 50000}
                required
                disabled={saving}
                value={form.value}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, value: e.target.value }))
                }
                placeholder={form.type === 'percent' ? '10' : '50'}
                className="w-full px-3 py-2 text-sm font-mono-tabular bg-slate-950 border border-slate-700 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
            </div>

            {/* Minimum Order Amount */}
            <div>
              <label
                htmlFor="admin-coupon-min-order"
                className="block text-xs font-medium text-slate-300 mb-1"
              >
                Minimum Order Amount (BDT)
              </label>
              <input
                id="admin-coupon-min-order"
                type="number"
                min={0}
                disabled={saving}
                value={form.minOrderAmount}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, minOrderAmount: e.target.value }))
                }
                placeholder="0 (no minimum)"
                className="w-full px-3 py-2 text-sm font-mono-tabular bg-slate-950 border border-slate-700 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
            </div>

            {/* Max Discount Cap (for percent) */}
            <div>
              <label
                htmlFor="admin-coupon-max-discount"
                className="block text-xs font-medium text-slate-300 mb-1"
              >
                Max Discount Cap (BDT, optional)
              </label>
              <input
                id="admin-coupon-max-discount"
                type="number"
                min={0}
                disabled={saving || form.type !== 'percent'}
                value={form.type === 'percent' ? form.maxDiscount : ''}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, maxDiscount: e.target.value }))
                }
                placeholder={form.type === 'percent' ? 'e.g. 500 (blank = no cap)' : 'Percent only'}
                className="w-full px-3 py-2 text-sm font-mono-tabular bg-slate-950 border border-slate-700 rounded-xl text-white placeholder:text-slate-500 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
            </div>

            {/* Expiry Date */}
            <div>
              <label
                htmlFor="admin-coupon-expiry"
                className="block text-xs font-medium text-slate-300 mb-1"
              >
                Expiry Date (optional)
              </label>
              <input
                id="admin-coupon-expiry"
                type="date"
                disabled={saving}
                value={form.expiryDate}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, expiryDate: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm font-mono-tabular bg-slate-950 border border-slate-700 rounded-xl text-white [color-scheme:dark] focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
            </div>

            {/* Total Usage Limit */}
            <div>
              <label
                htmlFor="admin-coupon-usage-limit"
                className="block text-xs font-medium text-slate-300 mb-1"
              >
                Total Usage Limit (optional)
              </label>
              <input
                id="admin-coupon-usage-limit"
                type="number"
                min={0}
                disabled={saving}
                value={form.usageLimit}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, usageLimit: e.target.value }))
                }
                placeholder="Blank or 0 = unlimited"
                className="w-full px-3 py-2 text-sm font-mono-tabular bg-slate-950 border border-slate-700 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
            </div>

            {/* Per-User Limit */}
            <div>
              <label
                htmlFor="admin-coupon-per-user"
                className="block text-xs font-medium text-slate-300 mb-1"
              >
                Per-User Limit *
              </label>
              <input
                id="admin-coupon-per-user"
                type="number"
                min={1}
                required
                disabled={saving}
                value={form.perUserLimit}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, perUserLimit: e.target.value }))
                }
                placeholder="1"
                className="w-full px-3 py-2 text-sm font-mono-tabular bg-slate-950 border border-slate-700 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
            </div>

            {/* Active Toggle */}
            <div className="flex items-end">
              <label
                htmlFor="admin-coupon-active"
                className="w-full flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 cursor-pointer select-none"
              >
                <span className="text-xs font-semibold text-slate-200">
                  Active Status ({form.active ? 'ON' : 'OFF'})
                </span>
                <input
                  id="admin-coupon-active"
                  type="checkbox"
                  disabled={saving}
                  checked={form.active}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, active: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-600 bg-slate-900 text-[var(--primary-color)] focus:ring-2 focus:ring-[var(--primary-color)] cursor-pointer"
                />
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
            <button
              type="button"
              disabled={saving}
              onClick={closeForm}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              data-testid="admin-save-coupon-btn"
              className="inline-flex items-center gap-1.5 px-5 py-2 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] disabled:opacity-60 text-white text-xs font-semibold rounded-xl cursor-pointer"
            >
              {saving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{editingCoupon ? 'Update Coupon' : 'Create Coupon'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {/* Coupons List */}
      {loading && coupons.length === 0 ? (
        <div className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-8 text-center text-sm text-slate-400">
          Loading coupons from Firestore...
        </div>
      ) : coupons.length === 0 ? (
        <div className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-10 text-center space-y-3 text-slate-300">
          <div className="w-11 h-11 rounded-xl bg-slate-800 text-[var(--primary-accent-light)] flex items-center justify-center mx-auto">
            <Tag className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-white">No coupons created yet</p>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Create your first promo code (for example WELCOME10) so customers can apply discounts in the Cart and Checkout steps.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-white text-xs font-semibold rounded-xl cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Create First Coupon</span>
          </button>
        </div>
      ) : (
        <>
          {/* Mobile Cards */}
          <div className="lg:hidden space-y-3">
            {coupons.map((coupon) => {
              const expired = isCouponExpired(coupon.expiryDate);
              const isBusy = busyId === coupon.id;
              return (
                <article
                  key={coupon.id}
                  className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-4 space-y-3 text-slate-100"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono-tabular text-sm font-bold text-white">
                        {coupon.code}
                      </p>
                      <p className="text-xs font-semibold text-[var(--primary-accent-light)]">
                        {formatCouponValueSummary(coupon)}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleToggleActive(coupon)}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-lg border cursor-pointer ${
                        coupon.active
                          ? 'bg-emerald-950/70 border-emerald-700/70 text-emerald-300'
                          : 'bg-slate-800 border-slate-700 text-slate-400'
                      }`}
                    >
                      {coupon.active ? 'ON' : 'OFF'}
                    </button>
                  </div>

                  <dl className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-slate-800">
                    <div>
                      <dt className="text-slate-400">Type</dt>
                      <dd className="font-medium text-slate-200">
                        {coupon.type === 'percent' ? 'Percentage (%)' : 'Fixed BDT'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">Used Count</dt>
                      <dd className="font-mono-tabular font-semibold text-slate-100">
                        {coupon.usedCount}
                        {coupon.usageLimit ? ` / ${coupon.usageLimit}` : ' / ∞'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">Min Order / User Cap</dt>
                      <dd className="font-mono-tabular text-slate-200">
                        {coupon.minOrderAmount > 0
                          ? formatBdt(coupon.minOrderAmount)
                          : '৳0'}{' '}
                        · {coupon.perUserLimit}/user
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">Expiry</dt>
                      <dd className={expired ? 'text-rose-400 font-semibold' : 'text-slate-200'}>
                        {formatExpiryLabel(coupon.expiryDate)}
                        {expired ? ' (Expired)' : ''}
                      </dd>
                    </div>
                  </dl>

                  <div className="pt-2 border-t border-slate-800 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => openEditForm(coupon)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                    {confirmDeleteId === coupon.id ? (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDelete(coupon)}
                          className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-1.5 bg-slate-800 text-slate-300 text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteId(coupon.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-rose-950/70 hover:bg-rose-900 border border-rose-800/70 text-rose-200 text-xs font-semibold rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden lg:block bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl overflow-hidden text-slate-100">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-950/70 border-b border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    <th className="py-3 px-4">Code</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Value</th>
                    <th className="py-3 px-4">Limits</th>
                    <th className="py-3 px-4">Used Count</th>
                    <th className="py-3 px-4">Active</th>
                    <th className="py-3 px-4">Expiry</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80 text-xs">
                  {coupons.map((coupon) => {
                    const expired = isCouponExpired(coupon.expiryDate);
                    const isBusy = busyId === coupon.id;
                    return (
                      <tr
                        key={coupon.id}
                        className="hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-3 px-4 font-mono-tabular font-bold text-white whitespace-nowrap">
                          {coupon.code}
                        </td>
                        <td className="py-3 px-4 text-slate-300 whitespace-nowrap">
                          {coupon.type === 'percent' ? 'Percentage (%)' : 'Fixed BDT'}
                        </td>
                        <td className="py-3 px-4 font-mono-tabular font-semibold text-[var(--primary-accent-light)] whitespace-nowrap">
                          {formatCouponValueSummary(coupon)}
                        </td>
                        <td className="py-3 px-4 font-mono-tabular text-slate-300 whitespace-nowrap">
                          Min {coupon.minOrderAmount > 0 ? formatBdt(coupon.minOrderAmount) : '৳0'} ·{' '}
                          {coupon.perUserLimit}/user
                        </td>
                        <td className="py-3 px-4 font-mono-tabular text-slate-200 whitespace-nowrap">
                          {coupon.usedCount}
                          {coupon.usageLimit ? ` / ${coupon.usageLimit}` : ' / ∞'}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleToggleActive(coupon)}
                            className={`px-2.5 py-1 text-xs font-semibold rounded-lg border cursor-pointer disabled:opacity-50 ${
                              coupon.active
                                ? 'bg-emerald-950/70 border-emerald-700/70 text-emerald-300 hover:bg-emerald-900/70'
                                : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                            }`}
                          >
                            {coupon.active ? 'ON' : 'OFF'}
                          </button>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={
                              expired
                                ? 'text-rose-400 font-semibold'
                                : 'text-slate-300'
                            }
                          >
                            {formatExpiryLabel(coupon.expiryDate)}
                            {expired ? ' (Expired)' : ''}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              aria-label={`Edit coupon ${coupon.code}`}
                              onClick={() => openEditForm(coupon)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-lg cursor-pointer"
                            >
                              <Edit2 className="w-3 h-3" aria-hidden="true" />
                              <span>Edit</span>
                            </button>
                            {confirmDeleteId === coupon.id ? (
                              <>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleDelete(coupon)}
                                  className="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold rounded-lg cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1 bg-slate-800 text-slate-300 text-xs font-semibold rounded-lg cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                aria-label={`Delete coupon ${coupon.code}`}
                                onClick={() => setConfirmDeleteId(coupon.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-rose-950/70 hover:bg-rose-900 border border-rose-800/70 text-rose-200 text-xs font-semibold rounded-lg cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" aria-hidden="true" />
                                <span>Delete</span>
                              </button>
                            )}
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
    </section>
  );
}
