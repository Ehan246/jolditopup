import { Fragment, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Edit2,
  Loader2,
  Plus,
  Save,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { uploadToCloudinary } from '../../services/cloudinaryService';
import type { DepositMethodConfig } from '../../types/store';
import { subscribeEmonPayDeposit } from '../../services/realtimeCmsService';
import type { EmonPayDepositConfig } from '../../utils/emonpayDeposit';
import { EmonPayDepositRow } from './EmonPayDepositRow';
import { validateDepositMethodInput } from '../../utils/paymentGatewayUtils';

interface AdminDepositMethodsSectionProps {
  depositMethods: DepositMethodConfig[];
  brandLogoUrl?: string;
  onSaveDepositMethods: (methods: DepositMethodConfig[]) => Promise<void>;
  onNotifyToast?: (message: string) => void;
}

const DEFAULT_NEW_DEPOSIT_METHOD: DepositMethodConfig = {
  id: '',
  name: '',
  type: 'bKash',
  logoUrl: '',
  number: '',
  accountName: '',
  instructions: '',
  shortDescription: '',
  minAmount: 100,
  maxAmount: 25000,
  active: true,
  order: 10,
};

export function AdminDepositMethodsSection({
  depositMethods,
  brandLogoUrl,
  onSaveDepositMethods,
  onNotifyToast,
}: AdminDepositMethodsSectionProps) {
  const [methods, setMethods] = useState<DepositMethodConfig[]>(depositMethods);
  const [saving, setSaving] = useState<boolean>(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Modal / Form state
  const [editingMethod, setEditingMethod] = useState<DepositMethodConfig | null>(null);
  const [isAddingNew, setIsAddingNew] = useState<boolean>(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [formState, setFormState] = useState<DepositMethodConfig>(DEFAULT_NEW_DEPOSIT_METHOD);
  const [uploadingLogo, setUploadingLogo] = useState<boolean>(false);
  const [modalErr, setModalErr] = useState<string | null>(null);

  const [emonpay, setEmonpay] = useState<EmonPayDepositConfig | null>(null);
  useEffect(() => subscribeEmonPayDeposit(setEmonpay), []);

  useEffect(() => {
    setMethods(depositMethods);
  }, [depositMethods]);

  const handleToggleActive = async (id: string, currentActive: boolean) => {
    const updated = methods.map((m) =>
      m.id === id ? { ...m, active: !currentActive } : m
    );
    setMethods(updated);
    setSaving(true);
    setErrorMsg(null);
    try {
      await onSaveDepositMethods(updated);
      const msg = 'Wallet deposit method status updated.';
      setSuccessMsg(msg);
      onNotifyToast?.(msg);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update status.');
      setMethods(depositMethods);
    } finally {
      setSaving(false);
    }
  };

  const handleMoveOrder = async (index: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= methods.length) return;

    const copy = [...methods];
    const temp = copy[index];
    copy[index] = copy[targetIdx];
    copy[targetIdx] = temp;

    const reordered = copy.map((m, idx) => ({ ...m, order: idx + 1 }));
    setMethods(reordered);
    setSaving(true);
    try {
      await onSaveDepositMethods(reordered);
      onNotifyToast?.('Deposit methods order updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to reorder.');
      setMethods(depositMethods);
    } finally {
      setSaving(false);
    }
  };

  const openAddModal = () => {
    setFormState({
      ...DEFAULT_NEW_DEPOSIT_METHOD,
      id: `deposit-${Date.now().toString().slice(-4)}`,
      order: methods.length + 1,
    });
    setModalErr(null);
    setIsAddingNew(true);
    setEditingMethod(null);
  };

  const openEditModal = (method: DepositMethodConfig) => {
    setFormState({ ...method });
    setModalErr(null);
    setEditingMethod(method);
    setIsAddingNew(false);
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    setModalErr(null);
    try {
      const res = await uploadToCloudinary(file);
      setFormState((prev) => ({ ...prev, logoUrl: res.secure_url }));
      onNotifyToast?.('Logo uploaded successfully.');
    } catch (err) {
      setModalErr(err instanceof Error ? err.message : 'Failed to upload logo.');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalErr(null);

    const validation = validateDepositMethodInput(
      formState,
      methods,
      editingMethod?.id
    );
    if (!validation.valid) {
      setModalErr(validation.error ?? 'Invalid input.');
      return;
    }

    let nextMethods = [...methods];
    if (editingMethod) {
      nextMethods = nextMethods.map((m) =>
        m.id === editingMethod.id ? formState : m
      );
    } else {
      nextMethods.push(formState);
    }

    setSaving(true);
    try {
      await onSaveDepositMethods(nextMethods);
      setMethods(nextMethods);
      const msg = editingMethod
        ? 'Deposit method updated successfully.'
        : 'New deposit method added successfully.';
      setSuccessMsg(msg);
      onNotifyToast?.(msg);
      setIsAddingNew(false);
      setEditingMethod(null);
    } catch (err) {
      setModalErr(err instanceof Error ? err.message : 'Failed to save deposit method.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteMethod = async (id: string) => {
    const nextMethods = methods.filter((m) => m.id !== id);
    setSaving(true);
    setErrorMsg(null);
    try {
      await onSaveDepositMethods(nextMethods);
      setMethods(nextMethods);
      setConfirmDeleteId(null);
      const msg = 'Deposit method deleted.';
      setSuccessMsg(msg);
      onNotifyToast?.(msg);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete method.');
    } finally {
      setSaving(false);
    }
  };

  // Position of the EmonPay row among the manual methods
  const emonpayIndex = methods.filter((m) => m.order < (emonpay?.order ?? 0)).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark p-6 rounded-2xl shadow-xl">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Wallet className="w-6 h-6 text-[var(--primary-light)]" />
            Wallet Deposit Methods Management
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Configure MFS, Bank, and Upay accounts used by customers when adding money to their wallet. Saved to Realtime Database at <code className="text-[var(--primary-light)]">settings/depositMethods</code>.
          </p>
        </div>
        <button
          onClick={openAddModal}
          className="inline-flex items-center justify-center gap-2 theme-btn-primary font-medium px-4 py-2.5 rounded-xl transition-all shadow-lg cursor-pointer"
        >
          <Plus className="w-5 h-5" />
          Add Deposit Method
        </button>
      </div>

      {successMsg && (
        <div className="bg-emerald-950/40 border border-emerald-500/30 text-emerald-300 px-4 py-3 rounded-xl text-sm">
          {successMsg}
        </div>
      )}
      {errorMsg && (
        <div className="bg-rose-950/40 border border-rose-500/30 text-rose-300 px-4 py-3 rounded-xl text-sm">
          {errorMsg}
        </div>
      )}

      {/* Methods Table */}
      <div className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--card-border-dark)] bg-slate-950/50 text-xs font-semibold text-slate-400 uppercase tracking-wider">
                <th className="py-4 px-6">Order / Logo</th>
                <th className="py-4 px-6">Method Name & Type</th>
                <th className="py-4 px-6">Account Details</th>
                <th className="py-4 px-6">Limits (BDT)</th>
                <th className="py-4 px-6">Status</th>
                <th className="py-4 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 text-sm text-slate-300">
              {methods.map((method, idx) => (
                <Fragment key={method.id}>
                {idx === emonpayIndex && <EmonPayDepositRow config={emonpay} brandLogoUrl={brandLogoUrl} />}
                <tr className="hover:bg-slate-800/50 transition-colors">
                  <td className="py-4 px-6">
                    <div className="flex items-center gap-3">
                      <div className="flex flex-col gap-1">
                        <button
                          onClick={() => handleMoveOrder(idx, 'up')}
                          disabled={idx === 0 || saving}
                          className="p-1 rounded bg-slate-800 text-slate-400 hover:text-white disabled:opacity-30 transition-colors"
                          title="Move Up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleMoveOrder(idx, 'down')}
                          disabled={idx === methods.length - 1 || saving}
                          className="p-1 rounded bg-slate-800 text-slate-400 hover:text-white disabled:opacity-30 transition-colors"
                          title="Move Down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="w-10 h-10 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center overflow-hidden shrink-0">
                        {method.logoUrl ? (
                          <img
                            src={method.logoUrl}
                            alt={method.name}
                            className="w-full h-full object-contain p-1"
                          />
                        ) : (
                          <Wallet className="w-5 h-5 text-slate-400" />
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="py-4 px-6">
                    <div className="font-semibold text-white">{method.name}</div>
                    <div className="text-xs text-[var(--primary-light)] font-mono mt-0.5">
                      {method.type} · ID: {method.id}
                    </div>
                    {method.shortDescription && (
                      <div className="text-xs text-slate-400 mt-1 line-clamp-1">
                        {method.shortDescription}
                      </div>
                    )}
                  </td>
                  <td className="py-4 px-6 font-mono text-xs">
                    <div className="text-white font-bold">{method.number}</div>
                    <div className="text-slate-400">{method.accountName || '—'}</div>
                  </td>
                  <td className="py-4 px-6 text-xs font-mono">
                    <div className="text-emerald-400">Min: ৳{method.minAmount}</div>
                    <div className="text-slate-400">Max: ৳{method.maxAmount}</div>
                  </td>
                  <td className="py-4 px-6">
                    <button
                      onClick={() => handleToggleActive(method.id, method.active)}
                      disabled={saving}
                      className={`px-3 py-1 rounded-full text-xs font-medium transition-all ${
                        method.active
                          ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/20'
                          : 'bg-rose-500/10 text-rose-400 border border-rose-500/30 hover:bg-rose-500/20'
                      }`}
                    >
                      {method.active ? 'Active' : 'Disabled'}
                    </button>
                  </td>
                  <td className="py-4 px-6 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => openEditModal(method)}
                        className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
                        title="Edit Deposit Method"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setConfirmDeleteId(method.id)}
                        className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 transition-colors"
                        title="Delete Deposit Method"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
                </Fragment>
              ))}
              {methods.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No deposit methods configured. Add one above.
                  </td>
                </tr>
              )}
              {emonpayIndex >= methods.length && <EmonPayDepositRow config={emonpay} brandLogoUrl={brandLogoUrl} />}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {(isAddingNew || editingMethod) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] rounded-3xl max-w-2xl w-full p-6 shadow-2xl my-8">
            <div className="flex items-center justify-between pb-4 border-b border-[var(--card-border-dark)]">
              <h3 className="text-lg font-bold text-white">
                {editingMethod ? 'Edit Deposit Method' : 'Add New Deposit Method'}
              </h3>
              <button
                onClick={() => {
                  setIsAddingNew(false);
                  setEditingMethod(null);
                }}
                className="text-slate-400 hover:text-white p-1 rounded-lg bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalErr && (
              <div className="mt-4 bg-rose-950/40 border border-rose-500/30 text-rose-300 px-4 py-3 rounded-xl text-sm">
                {modalErr}
              </div>
            )}

            <form onSubmit={handleSaveModal} className="space-y-4 mt-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Method Name *
                  </label>
                  <input
                    type="text"
                    value={formState.name}
                    onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                    required
                    placeholder="e.g. bKash Personal"
                    className="w-full bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[var(--primary-color)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Unique ID Slug *
                  </label>
                  <input
                    type="text"
                    value={formState.id}
                    onChange={(e) => setFormState({ ...formState, id: e.target.value })}
                    required
                    placeholder="e.g. bkash-personal"
                    className="w-full bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] rounded-xl px-4 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-[var(--primary-color)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Gateway Type *
                  </label>
                  <select
                    value={formState.type}
                    onChange={(e) => setFormState({ ...formState, type: e.target.value })}
                    className="w-full bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[var(--primary-color)]"
                  >
                    <option value="bKash">bKash</option>
                    <option value="Nagad">Nagad</option>
                    <option value="Rocket">Rocket</option>
                    <option value="Bank">Bank</option>
                    <option value="Upay">Upay</option>
                    <option value="mfs">Other MFS</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Display Order
                  </label>
                  <input
                    type="number"
                    value={formState.order}
                    onChange={(e) => setFormState({ ...formState, order: Number(e.target.value) })}
                    className="w-full bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[var(--primary-color)]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Logo URL (Cloudinary Upload or Direct Link)
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={formState.logoUrl}
                    onChange={(e) => setFormState({ ...formState, logoUrl: e.target.value })}
                    placeholder="https://res.cloudinary.com/..."
                    className="flex-1 bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[var(--primary-color)]"
                  />
                  <label className="cursor-pointer bg-slate-800 hover:bg-slate-700 text-white text-xs font-medium px-4 py-2.5 rounded-xl flex items-center justify-center shrink-0 transition-colors">
                    {uploadingLogo ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Upload'}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleLogoUpload}
                      className="hidden"
                      disabled={uploadingLogo}
                    />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Account / Wallet Number *
                  </label>
                  <input
                    type="text"
                    value={formState.number}
                    onChange={(e) => setFormState({ ...formState, number: e.target.value })}
                    required
                    placeholder="017xxxxxxxx"
                    className="w-full bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] rounded-xl px-4 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-[var(--primary-color)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Account Title / Holder Name
                  </label>
                  <input
                    type="text"
                    value={formState.accountName}
                    onChange={(e) => setFormState({ ...formState, accountName: e.target.value })}
                    placeholder="JoldiTopUp Digital"
                    className="w-full bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[var(--primary-color)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Min Deposit Amount (BDT)
                  </label>
                  <input
                    type="number"
                    value={formState.minAmount}
                    onChange={(e) => setFormState({ ...formState, minAmount: Number(e.target.value) })}
                    min={1}
                    className="w-full bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[var(--primary-color)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Max Deposit Amount (BDT)
                  </label>
                  <input
                    type="number"
                    value={formState.maxAmount}
                    onChange={(e) => setFormState({ ...formState, maxAmount: Number(e.target.value) })}
                    min={1}
                    className="w-full bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[var(--primary-color)]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Short Description
                </label>
                <input
                  type="text"
                  value={formState.shortDescription}
                  onChange={(e) => setFormState({ ...formState, shortDescription: e.target.value })}
                  placeholder="Send Money / Cash In — within 15 mins"
                  className="w-full bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[var(--primary-color)]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Instructions for User
                </label>
                <textarea
                  rows={3}
                  value={formState.instructions}
                  onChange={(e) => setFormState({ ...formState, instructions: e.target.value })}
                  placeholder="Open your app, send money to this number, and copy the TrxID..."
                  className="w-full bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[var(--primary-color)]"
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="active-toggle"
                  checked={formState.active}
                  onChange={(e) => setFormState({ ...formState, active: e.target.checked })}
                  className="w-4 h-4 rounded bg-[var(--page-bg-dark)] border-[var(--card-border-dark)] text-[var(--primary-color)] focus:ring-[var(--primary-color)]"
                />
                <label htmlFor="active-toggle" className="text-sm text-slate-300">
                  Active (visible to customers on Wallet Add Money page)
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-[var(--card-border-dark)]">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddingNew(false);
                    setEditingMethod(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-sm font-medium transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 theme-btn-primary font-medium px-5 py-2 rounded-xl text-sm transition-all shadow-lg disabled:opacity-50 cursor-pointer"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  {editingMethod ? 'Save Changes' : 'Add Method'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] rounded-3xl max-w-md w-full p-6 shadow-2xl text-center space-y-4">
            <h3 className="text-lg font-bold text-white">Delete Deposit Method?</h3>
            <p className="text-sm text-slate-400">
              Are you sure you want to delete this deposit method? This action cannot be undone.
            </p>
            <div className="flex justify-center gap-3 pt-2">
              <button
                onClick={() => setConfirmDeleteId(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-sm font-medium transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDeleteMethod(confirmDeleteId)}
                disabled={saving}
                className="inline-flex items-center gap-2 bg-rose-600 hover:bg-rose-500 text-white font-medium px-5 py-2 rounded-xl text-sm transition-all shadow-lg shadow-rose-600/20 disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
