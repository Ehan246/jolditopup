import { useEffect, useState } from 'react';
import { Check, FileText, Loader2, RotateCcw, Save } from 'lucide-react';
import type { PolicyKey, PolicyPagesSettings } from '../../types/store';
import {
  DEFAULT_POLICY_PAGES,
  POLICY_PAGE_META,
  validatePoliciesInput,
} from '../../utils/adminLogic';

interface AdminPoliciesSectionProps {
  policies?: PolicyPagesSettings;
  onSavePolicies: (policies: PolicyPagesSettings) => Promise<void>;
  onNotifyToast?: (message: string) => void;
}

const POLICY_KEYS: PolicyKey[] = ['terms', 'refund', 'privacy', 'about'];

export function AdminPoliciesSection({
  policies,
  onSavePolicies,
  onNotifyToast,
}: AdminPoliciesSectionProps) {
  const [formState, setFormState] = useState<PolicyPagesSettings>(() => ({
    terms: policies?.terms ?? DEFAULT_POLICY_PAGES.terms,
    refund: policies?.refund ?? DEFAULT_POLICY_PAGES.refund,
    privacy: policies?.privacy ?? DEFAULT_POLICY_PAGES.privacy,
    about: policies?.about ?? DEFAULT_POLICY_PAGES.about,
  }));
  const [saving, setSaving] = useState<boolean>(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (policies) {
      setFormState({
        terms: policies.terms,
        refund: policies.refund,
        privacy: policies.privacy,
        about: policies.about,
      });
    }
  }, [policies?.terms, policies?.refund, policies?.privacy, policies?.about]);

  const handleFieldChange = (key: PolicyKey, value: string) => {
    setFormState((prev) => ({ ...prev, [key]: value }));
  };

  const handleResetDefault = (key: PolicyKey) => {
    setFormState((prev) => ({ ...prev, [key]: DEFAULT_POLICY_PAGES[key] }));
    setSuccessMsg(null);
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMsg(null);
    setErrorMsg(null);

    const check = validatePoliciesInput(formState);
    if (!check.valid) {
      setErrorMsg(check.error ?? 'Please fill in all four policy pages.');
      return;
    }

    setSaving(true);
    try {
      await onSavePolicies({
        terms: formState.terms.trim(),
        refund: formState.refund.trim(),
        privacy: formState.privacy.trim(),
        about: formState.about.trim(),
      });
      const msg = 'All four policy pages saved to Realtime Database (settings/policies).';
      setSuccessMsg(msg);
      onNotifyToast?.(msg);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to save policy pages.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-label="Policy Pages Management" className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Useful Links &amp; Policy Pages
        </h1>
        <p className="mt-0.5 text-sm text-slate-600">
          Edit the content for Terms &amp; Conditions (/terms), Returns &amp; Refund (/refund), Privacy Policy (/privacy), and About (/about). Supports Bengali and English text.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl p-5 sm:p-6 space-y-6 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--card-border)] pb-4">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-lg bg-[var(--primary-light)] text-[var(--primary-text)] flex items-center justify-center">
              <FileText className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Policy Content Editor
              </h2>
              <p className="text-xs text-slate-500">
                Saved live in Realtime Database at{' '}
                <code className="font-mono-tabular">settings/policies</code>.
              </p>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] disabled:opacity-60 text-white text-xs font-semibold rounded-lg cursor-pointer shadow-xs"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{saving ? 'Saving...' : 'Save All Policies'}</span>
          </button>
        </div>

        <div className="space-y-6">
          {POLICY_KEYS.map((key) => {
            const meta = POLICY_PAGE_META[key];
            const val = formState[key];
            const textareaId = `admin-policy-${key}`;
            return (
              <div
                key={key}
                className="p-4 rounded-xl border border-[var(--card-border)] bg-[var(--surface-subtle)]/70 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <label
                      htmlFor={textareaId}
                      className="block text-sm font-bold text-slate-900"
                    >
                      {meta.title} ({meta.path})
                    </label>
                    <p className="text-xs text-slate-500">
                      RTDB key: <code className="font-mono-tabular">{key}</code> · {meta.banglaTitle}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleResetDefault(key)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-[var(--card-bg)] border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Reset Default</span>
                  </button>
                </div>

                <textarea
                  id={textareaId}
                  name={key}
                  rows={8}
                  value={val}
                  onChange={(e) => handleFieldChange(key, e.target.value)}
                  maxLength={15000}
                  className="w-full px-3.5 py-2.5 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] leading-relaxed"
                />
                <p className="text-[11px] text-slate-500">
                  {val.length}/15,000 characters · Separate sections with a blank line for clean dark-theme formatting.
                </p>
              </div>
            );
          })}
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700"
          >
            {errorMsg}
          </div>
        )}

        {successMsg && (
          <div
            role="status"
            className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-center gap-2"
          >
            <Check className="w-4 h-4 shrink-0 text-emerald-600" aria-hidden="true" />
            <span>{successMsg}</span>
          </div>
        )}
      </form>
    </section>
  );
}
