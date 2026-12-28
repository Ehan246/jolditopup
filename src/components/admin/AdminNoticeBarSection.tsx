import { useEffect, useState } from 'react';
import { Check, Loader2, Megaphone, Save } from 'lucide-react';
import type { NoticeBarSettings } from '../../types/store';
import { DEFAULT_NOTICE_TEXT, validateNoticeBarInput } from '../../utils/adminLogic';

interface AdminNoticeBarSectionProps {
  noticeBar?: NoticeBarSettings;
  onSaveNoticeBar: (isEnabled: boolean, text: string) => Promise<void>;
  onNotifyToast?: (message: string) => void;
}

export function AdminNoticeBarSection({
  noticeBar,
  onSaveNoticeBar,
  onNotifyToast,
}: AdminNoticeBarSectionProps) {
  const [noticeEnabled, setNoticeEnabled] = useState<boolean>(
    noticeBar?.isEnabled ?? true
  );
  const [noticeText, setNoticeText] = useState<string>(
    noticeBar?.text ?? DEFAULT_NOTICE_TEXT
  );
  const [saving, setSaving] = useState<boolean>(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (noticeBar) {
      setNoticeEnabled(noticeBar.isEnabled);
      setNoticeText(noticeBar.text);
    }
  }, [noticeBar?.isEnabled, noticeBar?.text]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMsg(null);
    setErrorMsg(null);

    const check = validateNoticeBarInput(noticeEnabled, noticeText);
    if (!check.valid) {
      setErrorMsg(check.error ?? 'Check notice bar settings.');
      return;
    }

    setSaving(true);
    try {
      await onSaveNoticeBar(noticeEnabled, noticeText.trim());
      const msg = noticeEnabled
        ? 'Notice bar saved and enabled live on homepage.'
        : 'Notice bar hidden/disabled live on homepage.';
      setSuccessMsg(msg);
      onNotifyToast?.(msg);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to save notice bar settings.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-label="Notice Bar Settings" className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Notice Bar Management
        </h1>
        <p className="mt-0.5 text-sm text-slate-600">
          Edit the scrolling top announcement bar and toggle its visibility across the storefront.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl p-5 sm:p-6 space-y-5 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-lg bg-[var(--primary-light)] text-[var(--primary-text)] flex items-center justify-center">
              <Megaphone className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Top Scrolling Announcement
              </h2>
              <p className="text-xs text-slate-500">
                Saved in Realtime Database at <code className="font-mono-tabular">settings/noticeBar</code>.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={noticeEnabled}
                onChange={(e) => setNoticeEnabled(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[var(--primary-color)]"></div>
              <span className="ml-2.5 text-xs font-bold text-slate-700">
                {noticeEnabled ? 'Notice ON' : 'Notice OFF'}
              </span>
            </label>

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
              <span>{saving ? 'Saving...' : 'Save Notice'}</span>
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <label
            htmlFor="admin-notice-textarea"
            className="block text-xs font-semibold text-slate-700"
          >
            Notice Text (supports Bengali &amp; English)
          </label>
          <textarea
            id="admin-notice-textarea"
            rows={3}
            value={noticeText}
            onChange={(e) => setNoticeText(e.target.value)}
            maxLength={500}
            placeholder="e.g. এখন থেকে দিন-রাত ২৪ ঘণ্টা টপ-আপ করলে অটোমেটিক ডেলিভারি হয়ে যাবে..."
            className="w-full px-3.5 py-2.5 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
          />
          <p className="text-[11px] text-slate-500">
            {noticeText.length}/500 characters · Hovering the notice bar pauses scrolling automatically.
          </p>
        </div>

        {/* Live Preview */}
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-slate-700">Live Storefront Preview</p>
          {noticeEnabled ? (
            <div className="bg-[var(--primary-dark)] text-white text-xs py-2 px-3 rounded-lg overflow-hidden flex items-center gap-2.5">
              <span className="inline-flex items-center px-2 py-0.5 rounded bg-[var(--primary-hover)] text-[var(--primary-light)] font-bold text-[10px] tracking-wider uppercase shrink-0">
                Notice
              </span>
              <div className="notice-marquee-viewport flex-1 min-w-0">
                <div className="notice-marquee-track font-medium text-white">
                  <span className="pr-16">{noticeText || DEFAULT_NOTICE_TEXT}</span>
                  <span className="pr-16" aria-hidden="true">
                    {noticeText || DEFAULT_NOTICE_TEXT}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-3 rounded-lg border border-dashed border-slate-300 bg-[var(--surface-subtle)] text-xs text-slate-500 text-center">
              Notice bar is currently OFF and hidden from storefront visitors.
            </div>
          )}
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
