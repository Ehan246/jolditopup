import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  CreditCard,
  Edit2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Smartphone,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { uploadToCloudinary } from '../../services/cloudinaryService';
import {
  fetchPaymentGatewaySecretsAdmin,
  savePaymentGatewaySecretsAdmin,
} from '../../services/adminService';
import type {
  AutomatedGatewaySettings,
  PaymentGatewaySecrets,
  PaymentGatewayType,
  PaymentMethodConfig,
} from '../../types/store';
import {
  DEFAULT_PAYMENT_GATEWAY_CONFIG,
  validateAutomatedGatewayInput,
} from '../../utils/adminLogic';
import { validatePaymentMethodInput } from '../../utils/paymentGatewayUtils';

interface AdminPaymentGatewaySectionProps {
  paymentMethods: PaymentMethodConfig[];
  paymentGateways?: AutomatedGatewaySettings;
  brandLogoUrl?: string;
  onSavePaymentMethods: (methods: PaymentMethodConfig[]) => Promise<void>;
  onSavePaymentGateways: (config: AutomatedGatewaySettings) => Promise<void>;
  onNotifyToast?: (message: string) => void;
}

const EMPTY_SECRETS: PaymentGatewaySecrets = {
  sslcommerzStorePassword: '',
  bkashAppKey: '',
  bkashAppSecret: '',
  nagadPublicKey: '',
  nagadPrivateKey: '',
};

const DEFAULT_NEW_METHOD: PaymentMethodConfig = {
  id: '',
  name: '',
  type: 'mfs',
  logoUrl: '',
  number: '',
  accountName: '',
  instructions: '',
  shortDescription: '',
  active: true,
  order: 10,
};

export function AdminPaymentGatewaySection({
  paymentMethods,
  paymentGateways,
  brandLogoUrl,
  onSavePaymentMethods,
  onSavePaymentGateways,
  onNotifyToast,
}: AdminPaymentGatewaySectionProps) {
  const [methods, setMethods] = useState<PaymentMethodConfig[]>(paymentMethods);
  const [savingMethods, setSavingMethods] = useState<boolean>(false);
  const [methodMsg, setMethodMsg] = useState<string | null>(null);
  const [methodErr, setMethodErr] = useState<string | null>(null);

  // Modal State for Add / Edit
  const [editingMethod, setEditingMethod] = useState<PaymentMethodConfig | null>(null);
  const [isAddingNew, setIsAddingNew] = useState<boolean>(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [formState, setFormState] = useState<PaymentMethodConfig>(DEFAULT_NEW_METHOD);
  const [uploadingLogo, setUploadingLogo] = useState<boolean>(false);
  const [uploadingQrImage, setUploadingQrImage] = useState<boolean>(false);
  const [modalErr, setModalErr] = useState<string | null>(null);

  // Automated Gateways State
  const [gatewayConfig, setGatewayConfig] = useState<AutomatedGatewaySettings>(
    paymentGateways ?? DEFAULT_PAYMENT_GATEWAY_CONFIG
  );
  const [secrets, setSecrets] = useState<PaymentGatewaySecrets>(EMPTY_SECRETS);
  const [loadingSecrets, setLoadingSecrets] = useState<boolean>(true);
  const [secretsLoadFailed, setSecretsLoadFailed] = useState<boolean>(false);
  const [secretsLoadError, setSecretsLoadError] = useState<string | null>(null);
  const [showSecrets, setShowSecrets] = useState<boolean>(false);
  const [savingGateways, setSavingGateways] = useState<boolean>(false);
  const [gatewayMsg, setGatewayMsg] = useState<string | null>(null);
  const [gatewayErr, setGatewayErr] = useState<string | null>(null);

  useEffect(() => {
    setMethods(paymentMethods);
  }, [paymentMethods]);

  useEffect(() => {
    if (paymentGateways) {
      setGatewayConfig(paymentGateways);
    }
  }, [paymentGateways]);

  const loadSecrets = useCallback(async (isActiveCheck?: () => boolean) => {
    setLoadingSecrets(true);
    setSecretsLoadFailed(false);
    setSecretsLoadError(null);
    try {
      const res = await fetchPaymentGatewaySecretsAdmin();
      if (!isActiveCheck || isActiveCheck()) {
        setSecrets(res);
      }
    } catch (err) {
      if (!isActiveCheck || isActiveCheck()) {
        setSecretsLoadFailed(true);
        setSecretsLoadError(
          err instanceof Error
            ? err.message
            : 'Unable to load existing payment gateway secrets.'
        );
      }
    } finally {
      if (!isActiveCheck || isActiveCheck()) {
        setLoadingSecrets(false);
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    void loadSecrets(() => active);
    return () => {
      active = false;
    };
  }, [loadSecrets]);

  const handleToggleActive = async (id: string, currentActive: boolean) => {
    const updated = methods.map((m) =>
      m.id === id ? { ...m, active: !currentActive } : m
    );
    setMethods(updated);
    setSavingMethods(true);
    setMethodErr(null);
    try {
      await onSavePaymentMethods(updated);
      const msg = 'Payment method status updated.';
      setMethodMsg(msg);
      onNotifyToast?.(msg);
    } catch (err) {
      setMethodErr(err instanceof Error ? err.message : 'Failed to update active state.');
      setMethods(paymentMethods); // revert
    } finally {
      setSavingMethods(false);
    }
  };

  const handleMoveOrder = async (index: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= methods.length) return;

    const copy = [...methods];
    const temp = copy[index];
    copy[index] = copy[targetIdx];
    copy[targetIdx] = temp;

    // reindex order numbers
    const reindexed = copy.map((m, idx) => ({ ...m, order: idx + 1 }));
    setMethods(reindexed);
    setSavingMethods(true);
    setMethodErr(null);
    try {
      await onSavePaymentMethods(reindexed);
      const msg = 'Payment methods reordered.';
      setMethodMsg(msg);
      onNotifyToast?.(msg);
    } catch (err) {
      setMethodErr(err instanceof Error ? err.message : 'Failed to reorder methods.');
      setMethods(paymentMethods);
    } finally {
      setSavingMethods(false);
    }
  };

  const handleDeleteMethod = async (id: string) => {
    const updated = methods.filter((m) => m.id !== id);
    setConfirmDeleteId(null);
    setMethods(updated);
    setSavingMethods(true);
    setMethodErr(null);
    try {
      await onSavePaymentMethods(updated);
      const msg = 'Payment method deleted successfully.';
      setMethodMsg(msg);
      onNotifyToast?.(msg);
    } catch (err) {
      setMethodErr(err instanceof Error ? err.message : 'Failed to delete method.');
      setMethods(paymentMethods);
    } finally {
      setSavingMethods(false);
    }
  };

  const openAddModal = () => {
    setModalErr(null);
    setFormState({
      ...DEFAULT_NEW_METHOD,
      id: `gateway-${Date.now().toString().slice(-6)}`,
      order: methods.length + 1,
    });
    setIsAddingNew(true);
    setEditingMethod(null);
  };

  const openEditModal = (method: PaymentMethodConfig) => {
    setModalErr(null);
    setFormState({ ...method });
    setIsAddingNew(false);
    setEditingMethod(method);
  };

  const handleModalLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    setModalErr(null);
    try {
      const res = await uploadToCloudinary(file, { folder: 'joldi_gateways' });
      setFormState((prev) => ({ ...prev, logoUrl: res.secure_url }));
    } catch (err) {
      setModalErr(err instanceof Error ? err.message : 'Failed to upload logo image.');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleModalQrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingQrImage(true);
    setModalErr(null);
    try {
      const res = await uploadToCloudinary(file, { folder: 'joldi_gateways' });
      setFormState((prev) => ({ ...prev, qrImageUrl: res.secure_url }));
    } catch (err) {
      setModalErr(err instanceof Error ? err.message : 'Failed to upload QR code image.');
    } finally {
      setUploadingQrImage(false);
    }
  };

  const handleSaveModalForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalErr(null);

    const check = validatePaymentMethodInput(
      formState,
      methods,
      editingMethod ? editingMethod.id : undefined
    );
    if (!check.valid) {
      setModalErr(check.error ?? 'Invalid input.');
      return;
    }

    const cleanQrImageUrl = (formState.qrImageUrl ?? '').trim();
    const normalizedItem: PaymentMethodConfig = {
      id: formState.id.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-'),
      name: formState.name.trim(),
      type: formState.type,
      logoUrl: formState.logoUrl.trim(),
      ...(cleanQrImageUrl ? { qrImageUrl: cleanQrImageUrl } : {}),
      number: formState.number.trim(),
      accountName: formState.accountName.trim(),
      instructions: formState.instructions.trim(),
      shortDescription: formState.shortDescription.trim(),
      active: formState.active !== false,
      order: Number.isFinite(formState.order) ? Math.max(1, Math.round(formState.order)) : methods.length + 1,
    };

    const unsorted = isAddingNew
      ? [...methods, normalizedItem]
      : methods.map((m) => (m.id === editingMethod?.id ? normalizedItem : m));
    const nextMethods = [...unsorted].sort((a, b) => a.order - b.order);

    setMethods(nextMethods);
    setEditingMethod(null);
    setIsAddingNew(false);
    setSavingMethods(true);
    setMethodErr(null);

    try {
      await onSavePaymentMethods(nextMethods);
      const msg = isAddingNew ? 'New payment method added!' : 'Payment method updated successfully.';
      setMethodMsg(msg);
      onNotifyToast?.(msg);
    } catch (err) {
      setMethodErr(err instanceof Error ? err.message : 'Failed to save payment methods.');
      setMethods(paymentMethods);
    } finally {
      setSavingMethods(false);
    }
  };

  const handleSaveAutomatedGateways = async (e: React.FormEvent) => {
    e.preventDefault();
    setGatewayMsg(null);
    setGatewayErr(null);

    if (loadingSecrets || secretsLoadFailed) {
      setGatewayErr(
        'Cannot save API credentials because existing secrets failed to load. Click "Retry Load" first so stored keys are not overwritten.'
      );
      return;
    }

    const nextConfig: AutomatedGatewaySettings = {
      ...gatewayConfig,
      sslcommerzConfigured: Boolean(
        gatewayConfig.sslcommerzStoreId.trim() &&
          secrets.sslcommerzStorePassword.trim()
      ),
      bkashConfigured: Boolean(
        gatewayConfig.bkashUsername.trim() &&
          secrets.bkashAppKey.trim() &&
          secrets.bkashAppSecret.trim()
      ),
      nagadConfigured: Boolean(
        gatewayConfig.nagadMerchantId.trim() &&
          secrets.nagadPublicKey.trim() &&
          secrets.nagadPrivateKey.trim()
      ),
    };

    const check = validateAutomatedGatewayInput(nextConfig);
    if (!check.valid) {
      setGatewayErr(check.error ?? 'Check gateway credentials.');
      return;
    }

    setSavingGateways(true);
    try {
      await Promise.all([
        onSavePaymentGateways(nextConfig),
        savePaymentGatewaySecretsAdmin(secrets),
      ]);
      setGatewayConfig(nextConfig);
      const msg = 'Payment gateway API credentials saved securely.';
      setGatewayMsg(msg);
      onNotifyToast?.(msg);
    } catch (err) {
      setGatewayErr(
        err instanceof Error ? err.message : 'Unable to save automated gateway settings.'
      );
    } finally {
      setSavingGateways(false);
    }
  };

  const handleToggleEmonPay = async (nextEnabled: boolean) => {
    const previous = gatewayConfig;
    const nextConfig: AutomatedGatewaySettings = {
      ...gatewayConfig,
      emonpayEnabled: nextEnabled,
    };
    setGatewayConfig(nextConfig);
    setGatewayMsg(null);
    setGatewayErr(null);
    setSavingGateways(true);
    try {
      await onSavePaymentGateways(nextConfig);
      const msg = nextEnabled
        ? 'JoldiTopUp Automatic Gateway enabled.'
        : 'JoldiTopUp Automatic Gateway disabled.';
      setGatewayMsg(msg);
      onNotifyToast?.(msg);
    } catch (err) {
      setGatewayConfig(previous);
      setGatewayErr(
        err instanceof Error
          ? err.message
          : 'Unable to update JoldiTopUp Automatic Gateway toggle.'
      );
    } finally {
      setSavingGateways(false);
    }
  };

  return (
    <section aria-label="Payment Gateway Management" className="space-y-6 text-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Payment Gateway Settings
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Manage dynamic payment methods, receiving numbers, instructions, and automated MFS/SSL API credentials.
          </p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer shadow-xs"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Add Payment Method</span>
        </button>
      </div>

      {/* Payment Methods List */}
      <div className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-2xl p-5 sm:p-6 space-y-5 shadow-xs">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-[var(--primary-light)] text-[var(--primary-text)] flex items-center justify-center">
              <CreditCard className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Payment Methods ({methods.length})
              </h2>
              <p className="text-xs text-slate-500">
                Real-time sync to checkout page. Active methods are shown to customers.
              </p>
            </div>
          </div>
          {savingMethods && (
            <span className="inline-flex items-center gap-1.5 text-xs text-[var(--primary-text)] font-medium">
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              <span>Saving changes...</span>
            </span>
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto border border-[var(--card-border)] rounded-xl">
          <table
            data-testid="payment-gateways-table"
            className="w-full text-left border-collapse text-xs"
          >
            <thead>
              <tr className="bg-[var(--surface-subtle)] border-b border-[var(--card-border)] text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                <th className="py-3 px-3">Order</th>
                <th className="py-3 px-3">Payment Method</th>
                <th className="py-3 px-3">Type</th>
                <th className="py-3 px-3">Number &amp; Account</th>
                <th className="py-3 px-3">Short Description</th>
                <th className="py-3 px-3">Active</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {methods.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 px-4 text-center text-slate-500">
                    No payment methods configured yet. Click &ldquo;Add Payment Method&rdquo; to create one.
                  </td>
                </tr>
              ) : (
                methods.map((m, idx) => (
                  <tr
                    key={m.id}
                    className={`hover:bg-[var(--surface-subtle)]/80 ${m.active ? '' : 'bg-[var(--surface-subtle)]/60 opacity-75'}`}
                  >
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <span className="font-mono-tabular font-bold text-[var(--primary-text)] w-6">
                          #{m.order}
                        </span>
                        <div className="inline-flex items-center border border-[var(--card-border)] rounded-md bg-[var(--card-bg)]">
                          <button
                            type="button"
                            title="Move Up"
                            aria-label={`Move ${m.name} up`}
                            disabled={idx === 0 || savingMethods}
                            onClick={() => void handleMoveOrder(idx, 'up')}
                            className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            title="Move Down"
                            aria-label={`Move ${m.name} down`}
                            disabled={idx === methods.length - 1 || savingMethods}
                            onClick={() => void handleMoveOrder(idx, 'down')}
                            className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-slate-100 border border-[var(--card-border)] flex items-center justify-center shrink-0 overflow-hidden">
                          {m.logoUrl ? (
                            <img
                              src={m.logoUrl}
                              alt={m.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-contain p-0.5"
                            />
                          ) : (
                            <CreditCard className="w-4 h-4 text-slate-400" aria-hidden="true" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate">{m.name}</p>
                          <p className="font-mono-tabular text-[11px] text-slate-500 truncate">
                            {m.id}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-md bg-slate-100 text-slate-700 border border-[var(--card-border)]">
                        {m.type}
                      </span>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <p className="font-mono-tabular font-semibold text-slate-900">
                        {m.number || '—'}
                      </p>
                      {m.accountName && (
                        <p className="text-[11px] text-slate-500 truncate max-w-[180px]">
                          {m.accountName}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-3 max-w-[220px]">
                      <p className="text-slate-600 truncate">
                        {m.shortDescription || m.instructions || '—'}
                      </p>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={m.active}
                          disabled={savingMethods}
                          onChange={() => void handleToggleActive(m.id, m.active)}
                          className="sr-only peer"
                        />
                        <div className="w-9 h-5 bg-slate-300 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[var(--primary-color)]"></div>
                        <span className="ml-2 text-xs font-semibold text-slate-700">
                          {m.active ? 'Active' : 'Inactive'}
                        </span>
                      </label>
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      {confirmDeleteId === m.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={savingMethods}
                            onClick={() => void handleDeleteMethod(m.id)}
                            className="px-2.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-semibold rounded-lg cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            data-testid={`edit-gateway-${m.id}`}
                            onClick={() => openEditModal(m)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg transition-colors cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            data-testid={`delete-gateway-${m.id}`}
                            onClick={() => setConfirmDeleteId(m.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold rounded-lg transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Delete</span>
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden space-y-3">
          {methods.map((m, idx) => (
            <div
              key={m.id}
              className={`p-4 rounded-xl border flex flex-col gap-3 transition-colors ${
                m.active ? 'border-[var(--card-border)] bg-[var(--card-bg)]' : 'border-[var(--card-border)] bg-[var(--surface-subtle)]/70 opacity-75'
              }`}
            >
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-slate-100 border border-[var(--card-border)] flex items-center justify-center shrink-0 overflow-hidden">
                  {m.logoUrl ? (
                    <img
                      src={m.logoUrl}
                      alt={m.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain p-0.5"
                    />
                  ) : (
                    <CreditCard className="w-5 h-5 text-slate-400" aria-hidden="true" />
                  )}
                </div>

                <div className="min-w-0 space-y-0.5 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-display text-sm font-bold text-slate-900 truncate">
                      {m.name}
                    </h3>
                    <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-md bg-slate-100 text-slate-700 border border-[var(--card-border)]">
                      {m.type}
                    </span>
                    <span className="font-mono-tabular text-xs font-semibold text-[var(--primary-text)]">
                      #{m.order}
                    </span>
                  </div>
                  <p className="text-xs font-mono-tabular text-slate-600">
                    A/C: <strong className="text-slate-900">{m.number}</strong>
                    {m.accountName ? ` (${m.accountName})` : ''}
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    {m.shortDescription || m.instructions || 'No description provided.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <div className="flex items-center gap-2">
                  <div className="flex items-center border border-[var(--card-border)] rounded-lg p-0.5 bg-[var(--surface-subtle)]">
                    <button
                      type="button"
                      title="Move Up"
                      disabled={idx === 0 || savingMethods}
                      onClick={() => void handleMoveOrder(idx, 'up')}
                      className="p-1 text-slate-600 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      title="Move Down"
                      disabled={idx === methods.length - 1 || savingMethods}
                      onClick={() => void handleMoveOrder(idx, 'down')}
                      className="p-1 text-slate-600 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={m.active}
                      disabled={savingMethods}
                      onChange={() => void handleToggleActive(m.id, m.active)}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-300 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[var(--primary-color)]"></div>
                    <span className="ml-2 text-xs font-semibold text-slate-700">
                      {m.active ? 'Active' : 'Inactive'}
                    </span>
                  </label>
                </div>

                {confirmDeleteId === m.id ? (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={savingMethods}
                      onClick={() => void handleDeleteMethod(m.id)}
                      className="px-2.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(m)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(m.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {methodErr && (
          <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
            {methodErr}
          </div>
        )}

        {methodMsg && (
          <div role="status" className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{methodMsg}</span>
          </div>
        )}
      </div>

      {/* Automated Gateways & Credentials */}
      <form
        onSubmit={handleSaveAutomatedGateways}
        className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-2xl p-5 sm:p-6 space-y-5 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-slate-900 text-[var(--primary-accent-light)] flex items-center justify-center">
              <KeyRound className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                SSLCommerz &amp; Merchant API Credentials
              </h2>
              <p className="text-xs text-slate-500 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                <span>API credentials for automated payment gateways.</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSecrets((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
            >
              {showSecrets ? <EyeOff className="w-3.5 h-3.5" aria-hidden="true" /> : <Eye className="w-3.5 h-3.5" aria-hidden="true" />}
              <span>{showSecrets ? 'Hide Keys' : 'Reveal Keys'}</span>
            </button>

            <button
              type="submit"
              disabled={savingGateways || loadingSecrets || secretsLoadFailed}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              {savingGateways ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Save className="w-3.5 h-3.5" aria-hidden="true" />}
              <span>{savingGateways ? 'Saving...' : 'Save API Config'}</span>
            </button>
          </div>
        </div>

        {secretsLoadFailed && (
          <div
            role="alert"
            data-testid="secrets-load-error-alert"
            className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 flex flex-wrap items-center justify-between gap-3 text-xs"
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <p className="font-bold">Existing API secrets failed to load — saving is disabled.</p>
                <p className="mt-0.5 text-amber-800 break-words">
                  {secretsLoadError || 'Retry loading before making changes so stored keys are not overwritten with blank values.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void loadSecrets()}
              disabled={loadingSecrets}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer disabled:opacity-60 shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingSecrets ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Retry Load</span>
            </button>
          </div>
        )}

        {/* EmonPay Automated Gateway */}
        <div className="p-4 sm:p-5 rounded-xl border border-cyan-200 bg-cyan-50/70 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {brandLogoUrl ? (
                <img
                  src={brandLogoUrl}
                  alt="JoldiTopUp"
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-xl object-contain bg-white border border-cyan-200 p-1 shrink-0"
                />
              ) : (
                <span className="w-9 h-9 rounded-xl bg-cyan-600 text-white flex items-center justify-center shrink-0">
                  <Zap className="w-4 h-4" aria-hidden="true" />
                </span>
              )}
              <div>
                <h3 className="font-display text-sm sm:text-base font-bold text-slate-900">
                  JoldiTopUp Automatic Gateway
                </h3>
                <p className="text-xs text-slate-600">
                  Instant bKash, Nagad, Rocket &amp; Card payments — auto verified. This switch controls checkout; wallet deposit has its own under Wallet Deposit Methods.
                </p>
              </div>
            </div>

            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                data-testid="emonpay-admin-toggle"
                aria-label="Enable JoldiTopUp Automatic Gateway"
                checked={gatewayConfig.emonpayEnabled === true}
                disabled={savingGateways}
                onChange={(e) => void handleToggleEmonPay(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-10 h-5 bg-slate-300 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-cyan-600"></div>
              <span className="ml-2 text-xs font-bold text-slate-800">
                {gatewayConfig.emonpayEnabled === true ? 'ENABLED' : 'DISABLED'}
              </span>
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[11px] text-slate-700 pt-1">
            <div className="p-2.5 rounded-lg bg-white/80 border border-cyan-200/80">
              <p className="font-semibold text-slate-900">Create Endpoint</p>
              <p className="font-mono-tabular text-slate-600 mt-0.5">/api/emonpay/create</p>
            </div>
            <div className="p-2.5 rounded-lg bg-white/80 border border-cyan-200/80">
              <p className="font-semibold text-slate-900">Verify Endpoint</p>
              <p className="font-mono-tabular text-slate-600 mt-0.5">/api/emonpay/verify</p>
            </div>
            <div className="p-2.5 rounded-lg bg-white/80 border border-cyan-200/80">
              <p className="font-semibold text-slate-900">Webhook Endpoint</p>
              <p className="font-mono-tabular text-slate-600 mt-0.5">/api/emonpay/webhook</p>
            </div>
          </div>

          <p className="text-[11px] text-slate-600">
            API Key &amp; Service Account credentials are stored strictly in Cloudflare Pages Secrets (
            <code className="font-mono text-slate-800">EMONPAY_API_KEY</code>,{' '}
            <code className="font-mono text-slate-800">FIREBASE_SERVICE_ACCOUNT</code>,{' '}
            <code className="font-mono text-slate-800">FIREBASE_PROJECT_ID</code>) and never exposed to client code.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* SSLCommerz */}
          <div className="p-4 rounded-xl border border-[var(--card-border)] bg-[var(--surface-subtle)]/70 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-sm font-bold text-slate-900">SSLCommerz</span>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={gatewayConfig.sslcommerzEnabled}
                  onChange={(e) =>
                    setGatewayConfig((prev) => ({ ...prev, sslcommerzEnabled: e.target.checked }))
                  }
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-slate-300 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[var(--primary-color)]"></div>
                <span className="ml-2 text-xs font-semibold text-slate-700">
                  {gatewayConfig.sslcommerzEnabled ? 'ON' : 'OFF'}
                </span>
              </label>
            </div>
            <div>
              <label htmlFor="ssl-store-id" className="block text-[11px] font-semibold text-slate-600 mb-1">
                Store ID
              </label>
              <input
                id="ssl-store-id"
                type="text"
                value={gatewayConfig.sslcommerzStoreId}
                onChange={(e) =>
                  setGatewayConfig((prev) => ({ ...prev, sslcommerzStoreId: e.target.value }))
                }
                placeholder="e.g. joldistorelive"
                className="w-full px-3 py-1.5 text-xs font-mono-tabular bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
            </div>
            <div>
              <label htmlFor="ssl-store-pass" className="block text-[11px] font-semibold text-slate-600 mb-1">
                Store Password
              </label>
              <input
                id="ssl-store-pass"
                type={showSecrets ? 'text' : 'password'}
                disabled={loadingSecrets || secretsLoadFailed}
                value={secrets.sslcommerzStorePassword}
                onChange={(e) =>
                  setSecrets((prev) => ({ ...prev, sslcommerzStorePassword: e.target.value }))
                }
                placeholder={loadingSecrets ? 'Loading...' : secretsLoadFailed ? 'Load failed — retry above' : 'Store password'}
                className="w-full px-3 py-1.5 text-xs font-mono-tabular bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] disabled:opacity-60 disabled:cursor-not-allowed"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={gatewayConfig.sslcommerzSandbox}
                onChange={(e) =>
                  setGatewayConfig((prev) => ({ ...prev, sslcommerzSandbox: e.target.checked }))
                }
                className="rounded border-slate-300 text-[var(--primary-text)]"
              />
              <span>Sandbox Mode (Testing)</span>
            </label>
          </div>

          {/* bKash Merchant API */}
          <div className="p-4 rounded-xl border border-[var(--card-border)] bg-[var(--surface-subtle)]/70 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-sm font-bold text-slate-900">bKash Merchant API</span>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={gatewayConfig.bkashApiEnabled}
                  onChange={(e) =>
                    setGatewayConfig((prev) => ({ ...prev, bkashApiEnabled: e.target.checked }))
                  }
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-slate-300 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[var(--primary-color)]"></div>
                <span className="ml-2 text-xs font-semibold text-slate-700">
                  {gatewayConfig.bkashApiEnabled ? 'ON' : 'OFF'}
                </span>
              </label>
            </div>
            <div>
              <label htmlFor="bkash-username" className="block text-[11px] font-semibold text-slate-600 mb-1">
                Merchant Username
              </label>
              <input
                id="bkash-username"
                type="text"
                value={gatewayConfig.bkashUsername}
                onChange={(e) =>
                  setGatewayConfig((prev) => ({ ...prev, bkashUsername: e.target.value }))
                }
                placeholder="API username"
                className="w-full px-3 py-1.5 text-xs font-mono-tabular bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
            </div>
            <div>
              <label htmlFor="bkash-app-key" className="block text-[11px] font-semibold text-slate-600 mb-1">
                App Key
              </label>
              <input
                id="bkash-app-key"
                type={showSecrets ? 'text' : 'password'}
                disabled={loadingSecrets || secretsLoadFailed}
                value={secrets.bkashAppKey}
                onChange={(e) => setSecrets((prev) => ({ ...prev, bkashAppKey: e.target.value }))}
                placeholder={loadingSecrets ? 'Loading...' : secretsLoadFailed ? 'Load failed — retry above' : 'App Key'}
                className="w-full px-3 py-1.5 text-xs font-mono-tabular bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] disabled:opacity-60 disabled:cursor-not-allowed"
              />
            </div>
            <div>
              <label htmlFor="bkash-app-secret" className="block text-[11px] font-semibold text-slate-600 mb-1">
                App Secret
              </label>
              <input
                id="bkash-app-secret"
                type={showSecrets ? 'text' : 'password'}
                disabled={loadingSecrets || secretsLoadFailed}
                value={secrets.bkashAppSecret}
                onChange={(e) => setSecrets((prev) => ({ ...prev, bkashAppSecret: e.target.value }))}
                placeholder={loadingSecrets ? 'Loading...' : secretsLoadFailed ? 'Load failed — retry above' : 'App Secret'}
                className="w-full px-3 py-1.5 text-xs font-mono-tabular bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] disabled:opacity-60 disabled:cursor-not-allowed"
              />
            </div>
          </div>

          {/* Nagad Merchant API */}
          <div className="p-4 rounded-xl border border-[var(--card-border)] bg-[var(--surface-subtle)]/70 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-sm font-bold text-slate-900">Nagad Merchant API</span>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={gatewayConfig.nagadApiEnabled}
                  onChange={(e) =>
                    setGatewayConfig((prev) => ({ ...prev, nagadApiEnabled: e.target.checked }))
                  }
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-slate-300 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[var(--primary-color)]"></div>
                <span className="ml-2 text-xs font-semibold text-slate-700">
                  {gatewayConfig.nagadApiEnabled ? 'ON' : 'OFF'}
                </span>
              </label>
            </div>
            <div>
              <label htmlFor="nagad-merchant-id" className="block text-[11px] font-semibold text-slate-600 mb-1">
                Merchant ID
              </label>
              <input
                id="nagad-merchant-id"
                type="text"
                value={gatewayConfig.nagadMerchantId}
                onChange={(e) =>
                  setGatewayConfig((prev) => ({ ...prev, nagadMerchantId: e.target.value }))
                }
                placeholder="Nagad Merchant ID"
                className="w-full px-3 py-1.5 text-xs font-mono-tabular bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
            </div>
            <div>
              <label htmlFor="nagad-public-key" className="block text-[11px] font-semibold text-slate-600 mb-1">
                PG Public Key
              </label>
              <input
                id="nagad-public-key"
                type={showSecrets ? 'text' : 'password'}
                disabled={loadingSecrets || secretsLoadFailed}
                value={secrets.nagadPublicKey}
                onChange={(e) => setSecrets((prev) => ({ ...prev, nagadPublicKey: e.target.value }))}
                placeholder={loadingSecrets ? 'Loading...' : secretsLoadFailed ? 'Load failed — retry above' : 'Public Key'}
                className="w-full px-3 py-1.5 text-xs font-mono-tabular bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] disabled:opacity-60 disabled:cursor-not-allowed"
              />
            </div>
            <div>
              <label htmlFor="nagad-private-key" className="block text-[11px] font-semibold text-slate-600 mb-1">
                Merchant Private Key
              </label>
              <input
                id="nagad-private-key"
                type={showSecrets ? 'text' : 'password'}
                disabled={loadingSecrets || secretsLoadFailed}
                value={secrets.nagadPrivateKey}
                onChange={(e) => setSecrets((prev) => ({ ...prev, nagadPrivateKey: e.target.value }))}
                placeholder={loadingSecrets ? 'Loading...' : secretsLoadFailed ? 'Load failed — retry above' : 'Private Key'}
                className="w-full px-3 py-1.5 text-xs font-mono-tabular bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] disabled:opacity-60 disabled:cursor-not-allowed"
              />
            </div>
          </div>
        </div>

        {gatewayErr && (
          <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
            {gatewayErr}
          </div>
        )}

        {gatewayMsg && (
          <div role="status" className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{gatewayMsg}</span>
          </div>
        )}
      </form>

      {/* Add / Edit Method Modal */}
      {(editingMethod || isAddingNew) && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-modal rounded-2xl max-w-xl w-full p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {isAddingNew ? 'Add Payment Method' : `Edit Payment Method: ${editingMethod?.name}`}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setEditingMethod(null);
                  setIsAddingNew(false);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveModalForm} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="modal-method-name" className="block text-xs font-semibold text-slate-700 mb-1">
                    Method Name <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="modal-method-name"
                    type="text"
                    required
                    value={formState.name}
                    onChange={(e) => {
                      const name = e.target.value;
                      const slug = name.toLowerCase().replace(/[^a-z0-9_-]+/g, '-');
                      setFormState((prev) => ({
                        ...prev,
                        name,
                        id: isAddingNew && !prev.id ? slug : prev.id,
                      }));
                    }}
                    placeholder="e.g. bKash Personal"
                    className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                </div>

                <div>
                  <label htmlFor="modal-method-id" className="block text-xs font-semibold text-slate-700 mb-1">
                    Gateway ID Slug <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="modal-method-id"
                    type="text"
                    required
                    value={formState.id}
                    disabled={!isAddingNew}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, id: e.target.value }))
                    }
                    placeholder="e.g. bkash-personal"
                    className="w-full px-3.5 py-2 text-sm font-mono-tabular bg-[var(--surface-subtle)] border border-slate-300 rounded-xl disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="modal-method-type" className="block text-xs font-semibold text-slate-700 mb-1">
                    Gateway Type
                  </label>
                  <select
                    id="modal-method-type"
                    value={formState.type}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        type: e.target.value as PaymentGatewayType,
                      }))
                    }
                    className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] cursor-pointer"
                  >
                    <option value="mfs">MFS</option>
                    <option value="bank">Bank</option>
                    <option value="qr">QR</option>
                    {formState.type === 'wallet' && <option value="wallet">Wallet</option>}
                  </select>
                </div>

                <div>
                  <label htmlFor="modal-method-order" className="block text-xs font-semibold text-slate-700 mb-1">
                    Sort Order
                  </label>
                  <input
                    id="modal-method-order"
                    type="number"
                    value={formState.order}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, order: Number(e.target.value) || 1 }))
                    }
                    className="w-full px-3.5 py-2 text-sm font-mono-tabular bg-[var(--card-bg)] border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                </div>

                <div className="flex items-center pt-5">
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formState.active}
                      onChange={(e) =>
                        setFormState((prev) => ({ ...prev, active: e.target.checked }))
                      }
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-300 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[var(--primary-color)]"></div>
                    <span className="ml-2 text-xs font-semibold text-slate-700">
                      {formState.active ? 'Active (Visible)' : 'Inactive (Hidden)'}
                    </span>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="modal-method-number" className="block text-xs font-semibold text-slate-700 mb-1">
                    Receiving Number / ID <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="modal-method-number"
                    type="text"
                    required
                    value={formState.number}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, number: e.target.value }))
                    }
                    placeholder="e.g. 01798440210"
                    className="w-full px-3.5 py-2 text-sm font-mono-tabular bg-[var(--card-bg)] border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                </div>

                <div>
                  <label htmlFor="modal-method-acname" className="block text-xs font-semibold text-slate-700 mb-1">
                    Account Name / Title
                  </label>
                  <input
                    id="modal-method-acname"
                    type="text"
                    value={formState.accountName}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, accountName: e.target.value }))
                    }
                    placeholder="e.g. JoldiTopUp Digital"
                    className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="modal-method-logo-file" className="block text-xs font-semibold text-slate-700 mb-1">
                  Logo Image (Cloudinary Upload or URL)
                </label>
                <div className="flex items-start gap-3">
                  <div className="w-12 h-12 rounded-xl bg-slate-100 border border-[var(--card-border)] flex items-center justify-center shrink-0 overflow-hidden">
                    {formState.logoUrl ? (
                      <img src={formState.logoUrl} alt="" className="w-full h-full object-contain p-1" />
                    ) : (
                      <Smartphone className="w-5 h-5 text-slate-400" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-2">
                    <input
                      id="modal-method-logo-file"
                      type="file"
                      accept="image/*"
                      disabled={uploadingLogo}
                      onChange={handleModalLogoUpload}
                      className="block w-full text-xs text-slate-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-[var(--primary-light)] file:text-[var(--primary-text)] hover:file:brightness-95 cursor-pointer"
                    />
                    <input
                      id="modal-method-logourl"
                      type="url"
                      value={formState.logoUrl}
                      onChange={(e) =>
                        setFormState((prev) => ({ ...prev, logoUrl: e.target.value }))
                      }
                      placeholder="https://res.cloudinary.com/..."
                      className="w-full px-3 py-1.5 text-xs font-mono-tabular bg-[var(--surface-subtle)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                    />
                    {uploadingLogo && <p className="text-[11px] text-[var(--primary-text)]">Uploading logo to Cloudinary...</p>}
                  </div>
                </div>
              </div>

              {formState.type === 'qr' && (
                <div>
                  <label htmlFor="modal-method-qr-file" className="block text-xs font-semibold text-slate-700 mb-1">
                    QR Code Image (required unless Logo URL is your QR code)
                  </label>
                  <div className="flex items-start gap-3">
                    <div className="w-16 h-16 rounded-xl bg-white border border-[var(--card-border)] flex items-center justify-center shrink-0 overflow-hidden p-1">
                      {formState.qrImageUrl || formState.logoUrl ? (
                        <img
                          src={formState.qrImageUrl || formState.logoUrl}
                          alt=""
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <CreditCard className="w-5 h-5 text-slate-400" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0 space-y-2">
                      <input
                        id="modal-method-qr-file"
                        type="file"
                        accept="image/*"
                        disabled={uploadingQrImage}
                        onChange={handleModalQrUpload}
                        className="block w-full text-xs text-slate-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-[var(--primary-light)] file:text-[var(--primary-text)] hover:file:brightness-95 cursor-pointer"
                      />
                      <input
                        id="modal-method-qrurl"
                        type="url"
                        value={formState.qrImageUrl ?? ''}
                        onChange={(e) =>
                          setFormState((prev) => ({ ...prev, qrImageUrl: e.target.value }))
                        }
                        placeholder="https://res.cloudinary.com/... (QR scan image)"
                        className="w-full px-3 py-1.5 text-xs font-mono-tabular bg-[var(--surface-subtle)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                      />
                      <p className="text-[11px] text-slate-500">
                        Customers only see QR payment options that have a QR or Logo image configured.
                      </p>
                      {uploadingQrImage && <p className="text-[11px] text-[var(--primary-text)]">Uploading QR image...</p>}
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="modal-method-shortdesc" className="block text-xs font-semibold text-slate-700 mb-1">
                  Short Card Description
                </label>
                <input
                  id="modal-method-shortdesc"
                  type="text"
                  value={formState.shortDescription}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, shortDescription: e.target.value }))
                  }
                  placeholder="e.g. Send Money / Cash In — within 15 minutes"
                  className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                />
              </div>

              <div>
                <label htmlFor="modal-method-instructions" className="block text-xs font-semibold text-slate-700 mb-1">
                  Payment Instructions Text
                </label>
                <textarea
                  id="modal-method-instructions"
                  rows={3}
                  value={formState.instructions}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, instructions: e.target.value }))
                  }
                  placeholder="Detailed instructions shown when this payment method is selected..."
                  className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                ></textarea>
              </div>

              {modalErr && (
                <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
                  {modalErr}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setEditingMethod(null);
                    setIsAddingNew(false);
                  }}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploadingLogo || uploadingQrImage}
                  className="px-5 py-2 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] disabled:opacity-60 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer shadow-xs"
                >
                  {isAddingNew ? 'Add Method' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
