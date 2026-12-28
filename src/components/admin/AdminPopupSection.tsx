import { useEffect, useRef, useState } from 'react';
import {
  BellRing,
  Check,
  Loader2,
  Megaphone,
  Save,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { uploadPopupImageToCloudinary } from '../../services/cloudinaryService';
import type { PopupSettings } from '../../types/store';
import {
  DEFAULT_POPUP_SETTINGS,
  validatePopupSettingsInput,
} from '../../utils/adminLogic';

interface AdminPopupSectionProps {
  popup?: PopupSettings;
  onSavePopup: (next: PopupSettings) => Promise<void>;
  onNotifyToast?: (message: string) => void;
}

export function AdminPopupSection({
  popup,
  onSavePopup,
  onNotifyToast,
}: AdminPopupSectionProps) {
  const [form, setForm] = useState<PopupSettings>(
    popup ?? DEFAULT_POPUP_SETTINGS
  );
  const [uploading, setUploading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (popup) {
      setForm(popup);
    }
  }, [popup]);

  const handleImageUpload = async (file: File) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setUploading(true);
    try {
      const res = await uploadPopupImageToCloudinary(file);
      setForm((prev) => ({ ...prev, imageUrl: res.imageUrl }));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to upload popup image.'
      );
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMsg(null);
    setErrorMsg(null);

    const check = validatePopupSettingsInput(form);
    if (!check.valid) {
      setErrorMsg(check.error ?? 'Check popup fields.');
      return;
    }

    setSaving(true);
    try {
      await onSavePopup({
        ...form,
        title: form.title.trim(),
        message: form.message.trim(),
        imageUrl: (form.imageUrl || '').trim(),
        ctaLabel: (form.ctaLabel || '').trim(),
        ctaLink: (form.ctaLink || '').trim(),
      });
      const msg = form.isEnabled
        ? 'Homepage popup saved and activated live.'
        : 'Homepage popup settings saved (currently OFF).';
      setSuccessMsg(msg);
      onNotifyToast?.(msg);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to save popup settings.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-label="Popup Management" className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Popup Management
        </h1>
        <p className="mt-0.5 text-sm text-slate-600">
          Configure welcome offers, maintenance notices, or promotional popups on the homepage.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl p-5 sm:p-6 space-y-5 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-lg bg-[var(--primary-light)] text-[var(--primary-text)] flex items-center justify-center">
              <BellRing className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Homepage Modal Popup
              </h2>
              <p className="text-xs text-slate-500">
                Stored under <code className="font-mono-tabular">settings/popup</code> in Realtime Database.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={form.isEnabled}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, isEnabled: e.target.checked }))
                }
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[var(--primary-color)]"></div>
              <span className="ml-2.5 text-xs font-bold text-slate-700">
                {form.isEnabled ? 'Popup ON' : 'Popup OFF'}
              </span>
            </label>

            <button
              type="submit"
              disabled={saving || uploading}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] disabled:opacity-60 text-white text-xs font-semibold rounded-lg cursor-pointer shadow-xs"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{saving ? 'Saving...' : 'Save Popup'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Form Fields */}
          <div className="lg:col-span-7 space-y-4">
            <div>
              <label
                htmlFor="popup-title-input"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Popup Headline
              </label>
              <input
                id="popup-title-input"
                type="text"
                value={form.title}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, title: e.target.value }))
                }
                maxLength={120}
                placeholder="e.g. Eid Special 10% Bonus Diamonds!"
                className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
            </div>

            <div>
              <label
                htmlFor="popup-message-input"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Announcement Message
              </label>
              <textarea
                id="popup-message-input"
                rows={4}
                value={form.message}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, message: e.target.value }))
                }
                maxLength={1000}
                placeholder="Write offer details or important customer notice..."
                className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="popup-cta-label"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Button Text (Optional)
                </label>
                <input
                  id="popup-cta-label"
                  type="text"
                  value={form.ctaLabel || ''}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, ctaLabel: e.target.value }))
                  }
                  maxLength={50}
                  placeholder="e.g. Order Now"
                  className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                />
              </div>

              <div>
                <label
                  htmlFor="popup-cta-link"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Button Target (Product ID, view, or URL)
                </label>
                <input
                  id="popup-cta-link"
                  type="text"
                  value={form.ctaLink || ''}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, ctaLink: e.target.value }))
                  }
                  maxLength={500}
                  placeholder="e.g. ff-diamond-bd, wallet, or https://..."
                  className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                />
              </div>
            </div>

            <div className="space-y-2 p-3.5 rounded-xl border border-[var(--card-border)] bg-[var(--surface-subtle)]/70">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="popup-image-url"
                  className="text-xs font-semibold text-slate-700"
                >
                  Optional Promo Image (Cloudinary Upload or URL)
                </label>
                {form.imageUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({ ...prev, imageUrl: '' }))
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:text-rose-800 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                    <span>Clear Image</span>
                  </button>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  id="popup-image-url"
                  type="text"
                  value={form.imageUrl || ''}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, imageUrl: e.target.value }))
                  }
                  placeholder="https://res.cloudinary.com/..."
                  className="flex-1 px-3 py-2 text-xs font-mono-tabular bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                />
                <label
                  htmlFor="popup-image-file"
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-[var(--card-bg)] border border-slate-300 hover:border-[var(--primary-color)] text-slate-700 text-xs font-semibold rounded-lg cursor-pointer shrink-0"
                >
                  <input
                    ref={fileRef}
                    id="popup-image-file"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={uploading}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleImageUpload(file);
                    }}
                    className="sr-only"
                  />
                  <UploadCloud className="w-3.5 h-3.5 text-[var(--primary-color)]" aria-hidden="true" />
                  <span>{uploading ? 'Uploading...' : 'Upload Image'}</span>
                </label>
              </div>
            </div>
          </div>

          {/* Live Modal Card Preview */}
          <div className="lg:col-span-5 space-y-2">
            <p className="text-xs font-semibold text-slate-700">
              Live Modal Preview {form.isEnabled ? '(Active)' : '(Hidden)'}
            </p>
            <div className="rounded-2xl border border-[var(--card-border)] glass-card bg-[var(--card-bg)] shadow-sm overflow-hidden">
              {form.imageUrl?.trim() && (
                <div className="w-full h-36 bg-slate-900 overflow-hidden">
                  <img
                    src={form.imageUrl.trim()}
                    alt="Popup preview"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              <div className="p-4 space-y-2.5">
                <div className="flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-[var(--primary-light)] text-[var(--primary-text)] flex items-center justify-center shrink-0">
                    <Megaphone className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--primary-text)]">
                      Special Announcement
                    </p>
                    <p className="font-display text-sm font-bold text-slate-900 truncate">
                      {form.title || 'Popup Headline'}
                    </p>
                  </div>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed line-clamp-4 whitespace-pre-line">
                  {form.message || 'Popup message preview...'}
                </p>
                {form.ctaLabel?.trim() && (
                  <div className="pt-1 flex justify-end">
                    <span className="inline-flex items-center px-3 py-1.5 rounded-lg bg-[var(--primary-color)] text-white text-[11px] font-semibold">
                      {form.ctaLabel}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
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
