import { useEffect, useState } from 'react';
import { Zap } from 'lucide-react';
import {
  saveMoynaPayDepositEnabled,
  subscribeMoynaPayDeposit,
} from '../../services/realtimeCmsService';

export function MoynaPayDepositRow() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => subscribeMoynaPayDeposit(setEnabled), []);

  const toggle = async () => {
    setSaving(true);
    setError(null);
    try {
      await saveMoynaPayDepositEnabled(!enabled);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update MoynaPay.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <tr data-testid="moynapay-deposit-row" className="bg-cyan-950/20">
      <td className="py-4 px-6">
        <Zap className="w-5 h-5 text-cyan-300" aria-hidden="true" />
      </td>
      <td className="py-4 px-6" colSpan={3}>
        <p className="font-semibold text-white">MoynaPay Automatic Gateway</p>
        <p className="text-xs text-slate-400">
          Instant bKash, Nagad, Rocket &amp; Cards via Cloudflare Functions
        </p>
        {error && <p className="text-xs text-rose-300 mt-1">{error}</p>}
      </td>
      <td className="py-4 px-6">
        <span className={enabled ? 'text-emerald-300' : 'text-slate-400'}>
          {enabled === null ? 'Loading...' : enabled ? 'Active' : 'Disabled'}
        </span>
      </td>
      <td className="py-4 px-6 text-right">
        <button
          type="button"
          onClick={() => void toggle()}
          disabled={saving || enabled === null}
          className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
        >
          {saving ? 'Saving...' : enabled ? 'Disable' : 'Enable'}
        </button>
      </td>
    </tr>
  );
}
