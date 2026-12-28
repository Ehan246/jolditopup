import { useState } from 'react';
import { Zap } from 'lucide-react';
import { uploadToCloudinary } from '../../services/cloudinaryService';
import { saveEmonPayDeposit } from '../../services/realtimeCmsService';
import { formatBdt } from '../../utils/orderLogic';
import {
  validateEmonPayDepositConfig,
  type EmonPayDepositConfig,
} from '../../utils/emonpayDeposit';

const inputClass =
  'mt-1 w-full px-3 py-2 text-sm bg-slate-950 border border-slate-700 rounded-lg text-white';
const buttonClass =
  'px-3 py-1.5 rounded-lg border border-slate-700 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer';

export function EmonPayDepositRow({
  config,
  brandLogoUrl,
}: {
  config: EmonPayDepositConfig | null;
  brandLogoUrl?: string;
}) {
  const [form, setForm] = useState<EmonPayDepositConfig | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!config) {
    return (
      <tr>
        <td className="py-4 px-6 text-slate-400" colSpan={6}>Loading JoldiTopUp Automatic Gateway...</td>
      </tr>
    );
  }

  const displayLogoUrl = brandLogoUrl?.trim() || config.logoUrl;

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update JoldiTopUp Automatic Gateway.');
    } finally {
      setBusy(false);
    }
  };

  const set = (changes: Partial<EmonPayDepositConfig>) =>
    setForm((prev) => (prev ? { ...prev, ...changes } : prev));

  const save = () => {
    if (!form) return;
    const invalid = validateEmonPayDepositConfig(form);
    if (invalid) {
      setError(invalid);
      return;
    }
    void run(async () => {
      const { enabled: _enabled, ...fields } = form;
      await saveEmonPayDeposit({
        ...fields,
        displayName: fields.displayName.trim().slice(0, 60),
        shortDescription: fields.shortDescription.trim().slice(0, 140),
        logoUrl: fields.logoUrl.trim(),
      });
      setForm(null);
    });
  };

  return (
    <>
      <tr data-testid="emonpay-deposit-row" className="bg-cyan-950/20">
        <td className="py-4 px-6">
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-400">{config.order}</span>
            {displayLogoUrl ? (
              <img src={displayLogoUrl} alt="JoldiTopUp" referrerPolicy="no-referrer" className="w-10 h-10 object-contain rounded-lg bg-white/95 p-1" />
            ) : (
              <Zap className="w-6 h-6 text-cyan-300" aria-hidden="true" />
            )}
          </div>
        </td>
        <td className="py-4 px-6">
          <p className="font-semibold text-white">{config.displayName}</p>
          <p className="text-xs text-slate-400">Automatic Gateway</p>
        </td>
        <td className="py-4 px-6 text-xs text-slate-400">{config.shortDescription}</td>
        <td className="py-4 px-6 whitespace-nowrap">
          {formatBdt(config.minAmount)} – {formatBdt(config.maxAmount)}
        </td>
        <td className="py-4 px-6">
          <span className={config.enabled ? 'text-emerald-300' : 'text-slate-400'}>
            {config.enabled ? 'Active' : 'Disabled'}
          </span>
        </td>
        <td className="py-4 px-6 text-right whitespace-nowrap space-x-2">
          <button type="button" disabled={busy} className={buttonClass}
            onClick={() => void run(() => saveEmonPayDeposit({ enabled: !config.enabled }))}>
            {config.enabled ? 'Disable' : 'Enable'}
          </button>
          <button type="button" disabled={busy} className={buttonClass}
            onClick={() => { setError(null); setForm(form ? null : { ...config }); }}>
            {form ? 'Close' : 'Edit'}
          </button>
        </td>
      </tr>
      {(form || error) && (
        <tr className="bg-cyan-950/10">
          <td colSpan={6} className="py-4 px-6">
            {error && <p role="alert" className="text-xs text-rose-300 mb-2">{error}</p>}
            {form && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-slate-300">
                <label>Display name
                  <input className={inputClass} value={form.displayName} maxLength={60}
                    onChange={(e) => set({ displayName: e.target.value })} />
                </label>
                <label className="md:col-span-2">Short description
                  <input className={inputClass} value={form.shortDescription} maxLength={140}
                    onChange={(e) => set({ shortDescription: e.target.value })} />
                </label>
                <label>Min deposit (BDT)
                  <input type="number" className={inputClass} value={form.minAmount || ''}
                    onChange={(e) => set({ minAmount: Number(e.target.value) })} />
                </label>
                <label>Max deposit (BDT)
                  <input type="number" className={inputClass} value={form.maxAmount || ''}
                    onChange={(e) => set({ maxAmount: Number(e.target.value) })} />
                </label>
                <label>Order (0 shows first)
                  <input type="number" className={inputClass} value={form.order}
                    onChange={(e) => set({ order: Number(e.target.value) })} />
                </label>
                <label className="md:col-span-2">Logo URL
                  <input className={inputClass} value={form.logoUrl} placeholder="https://..."
                    onChange={(e) => set({ logoUrl: e.target.value })} />
                </label>
                <label>Or upload logo
                  <input type="file" accept="image/*" disabled={busy} className={inputClass}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      void run(async () => {
                        const res = await uploadToCloudinary(file);
                        set({ logoUrl: res.secure_url });
                      });
                    }} />
                </label>
                <div className="md:col-span-3">
                  <button type="button" disabled={busy} className={buttonClass} onClick={save}>
                    {busy ? 'Please wait...' : 'Save Gateway Settings'}
                  </button>
                </div>
              </div>
            )}
          </td>
        </tr>
      )}
    </>
  );
}
