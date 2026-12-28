import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Globe,
  Image as ImageIcon,
  Loader2,
  Save,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {
  uploadFaviconToCloudinary,
  uploadLogoToCloudinary,
} from '../../services/cloudinaryService';
import { updateDocumentFavicon } from '../../services/realtimeCmsService';
import type { SiteSettings } from '../../types/store';
import { validateSiteBrandingInput } from '../../utils/adminLogic';
import {
  FAVICON_TARGET_SIZE,
  formatFileBytes,
  processFaviconFile,
} from '../../utils/bannerImage';

interface AdminBrandingSectionProps {
  siteSettings: SiteSettings;
  onSaveSiteBranding: (
    siteTitle: string,
    faviconUrl: string,
    logoUrl: string
  ) => Promise<void>;
  onNotifyToast?: (message: string) => void;
}

export function AdminBrandingSection({
  siteSettings,
  onSaveSiteBranding,
  onNotifyToast,
}: AdminBrandingSectionProps) {
  const [siteTitleInput, setSiteTitleInput] = useState<string>(
    siteSettings.siteTitle
  );
  const [logoInput, setLogoInput] = useState<string>(siteSettings.logoUrl || '');
  const [faviconInput, setFaviconInput] = useState<string>(
    siteSettings.faviconUrl
  );

  const [savingBranding, setSavingBranding] = useState<boolean>(false);
  const [logoUploading, setLogoUploading] = useState<boolean>(false);
  const [logoDragOver, setLogoDragOver] = useState<boolean>(false);
  const [faviconUploading, setFaviconUploading] = useState<boolean>(false);
  const [faviconDragOver, setFaviconDragOver] = useState<boolean>(false);
  const [faviconMeta, setFaviconMeta] = useState<{
    originalBytes: number;
    compressedBytes: number;
  } | null>(null);

  const [brandingMsg, setBrandingMsg] = useState<string | null>(null);
  const [brandingErr, setBrandingErr] = useState<string | null>(null);

  const logoFileRef = useRef<HTMLInputElement | null>(null);
  const faviconFileRef = useRef<HTMLInputElement | null>(null);
  const faviconBlobPreviewRef = useRef<string | null>(null);

  useEffect(() => {
    setSiteTitleInput(siteSettings.siteTitle);
    setLogoInput(siteSettings.logoUrl || '');
    setFaviconInput(siteSettings.faviconUrl);
    if (siteSettings.faviconUrl) {
      updateDocumentFavicon(siteSettings.faviconUrl);
    }
  }, [siteSettings.siteTitle, siteSettings.logoUrl, siteSettings.faviconUrl]);

  useEffect(() => {
    return () => {
      if (faviconBlobPreviewRef.current) {
        URL.revokeObjectURL(faviconBlobPreviewRef.current);
      }
    };
  }, []);

  const handleLogoUpload = async (file: File) => {
    setBrandingErr(null);
    setBrandingMsg(null);
    setLogoUploading(true);
    try {
      const uploaded = await uploadLogoToCloudinary(file);
      setLogoInput(uploaded.logoUrl);
      await onSaveSiteBranding(
        siteTitleInput.trim(),
        faviconInput.trim(),
        uploaded.logoUrl
      );
      const msg = 'Main logo uploaded to Cloudinary and updated across header & footer.';
      setBrandingMsg(msg);
      onNotifyToast?.(msg);
    } catch (err) {
      setBrandingErr(
        err instanceof Error ? err.message : 'Unable to upload main logo to Cloudinary.'
      );
    } finally {
      setLogoUploading(false);
      if (logoFileRef.current) logoFileRef.current.value = '';
    }
  };

  const handleRemoveLogo = async () => {
    setBrandingErr(null);
    setBrandingMsg(null);
    setSavingBranding(true);
    try {
      setLogoInput('');
      await onSaveSiteBranding(siteTitleInput.trim(), faviconInput.trim(), '');
      const msg = 'Main logo removed; Navbar now falls back to site favicon icon.';
      setBrandingMsg(msg);
      onNotifyToast?.(msg);
    } catch (err) {
      setBrandingErr(
        err instanceof Error ? err.message : 'Unable to remove main logo.'
      );
    } finally {
      setSavingBranding(false);
    }
  };

  const handleFaviconUpload = async (file: File) => {
    setBrandingErr(null);
    setBrandingMsg(null);
    setFaviconUploading(true);
    try {
      const processed = await processFaviconFile(file);
      if (faviconBlobPreviewRef.current) {
        URL.revokeObjectURL(faviconBlobPreviewRef.current);
      }
      faviconBlobPreviewRef.current = processed.previewUrl;
      setFaviconMeta({
        originalBytes: processed.originalBytes,
        compressedBytes: processed.compressedBytes,
      });

      updateDocumentFavicon(processed.previewUrl);

      const uploaded = await uploadFaviconToCloudinary(file);
      setFaviconInput(uploaded.faviconUrl);
      updateDocumentFavicon(uploaded.faviconUrl);
      await onSaveSiteBranding(
        siteTitleInput.trim(),
        uploaded.faviconUrl,
        logoInput.trim()
      );

      const msg = 'Favicon resized to 32×32, saved to Realtime Database, and updated in browser tab.';
      setBrandingMsg(msg);
      onNotifyToast?.(msg);
    } catch (err) {
      setBrandingErr(
        err instanceof Error ? err.message : 'Unable to upload favicon to Cloudinary.'
      );
    } finally {
      setFaviconUploading(false);
      if (faviconFileRef.current) faviconFileRef.current.value = '';
    }
  };

  const handleRemoveFavicon = async () => {
    setBrandingErr(null);
    setBrandingMsg(null);
    setSavingBranding(true);
    try {
      setFaviconInput('');
      setFaviconMeta(null);
      if (faviconBlobPreviewRef.current) {
        URL.revokeObjectURL(faviconBlobPreviewRef.current);
        faviconBlobPreviewRef.current = null;
      }
      await onSaveSiteBranding(siteTitleInput.trim(), '', logoInput.trim());
      const msg = 'Favicon removed from database.';
      setBrandingMsg(msg);
      onNotifyToast?.(msg);
    } catch (err) {
      setBrandingErr(
        err instanceof Error ? err.message : 'Unable to remove favicon.'
      );
    } finally {
      setSavingBranding(false);
    }
  };

  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    setBrandingMsg(null);
    setBrandingErr(null);

    const check = validateSiteBrandingInput(
      siteTitleInput,
      faviconInput,
      logoInput
    );
    if (!check.valid) {
      setBrandingErr(check.error ?? 'Check branding fields.');
      return;
    }

    setSavingBranding(true);
    try {
      await onSaveSiteBranding(
        siteTitleInput.trim(),
        faviconInput.trim(),
        logoInput.trim()
      );
      if (faviconInput.trim()) {
        updateDocumentFavicon(faviconInput.trim());
      }
      const msg = 'Site title, main logo, and favicon saved live.';
      setBrandingMsg(msg);
      onNotifyToast?.(msg);
    } catch (err) {
      setBrandingErr(
        err instanceof Error ? err.message : 'Unable to save site branding.'
      );
    } finally {
      setSavingBranding(false);
    }
  };

  const brandPreviewName =
    siteTitleInput.split(/[—|–]/)[0]?.trim() || 'JoldiTopUp';

  return (
    <section aria-label="Logo and Favicon Settings" className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Logo &amp; Favicon
        </h1>
        <p className="mt-0.5 text-sm text-slate-600">
          Manage your site title, main header logo, and 32×32 browser tab favicon in real time.
        </p>
      </div>

      <form
        onSubmit={handleSaveBranding}
        className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl p-5 sm:p-6 space-y-6 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-lg bg-[var(--primary-light)] text-[var(--primary-text)] flex items-center justify-center">
              <Globe className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Brand Identity &amp; Browser Icon
              </h2>
              <p className="text-xs text-slate-500">
                Stored in Realtime Database under <code className="font-mono-tabular">settings</code>.
              </p>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingBranding || logoUploading || faviconUploading}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] disabled:opacity-60 text-white text-xs font-semibold rounded-lg cursor-pointer shadow-xs"
          >
            {savingBranding ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{savingBranding ? 'Saving...' : 'Save Branding'}</span>
          </button>
        </div>

        {/* Site Title + Live Navbar Preview */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 space-y-2">
            <label
              htmlFor="site-title-input"
              className="block text-xs font-semibold text-slate-700"
            >
              Website Title
            </label>
            <input
              id="site-title-input"
              type="text"
              value={siteTitleInput}
              onChange={(e) => setSiteTitleInput(e.target.value)}
              placeholder="e.g. JoldiTopUp — Instant Game Top-Up BD"
              className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
            />
            <p className="text-[11px] text-slate-500">
              Text before the dash (e.g. &quot;{brandPreviewName}&quot;) appears as the navbar wordmark; the full string updates browser tab &lt;title&gt;.
            </p>
          </div>

          <div className="lg:col-span-5 p-3.5 rounded-xl border border-[var(--card-border)] bg-[var(--surface-subtle)] space-y-2">
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Navbar Brand Preview
            </p>
            <div className="bg-[var(--card-bg)] border border-[var(--card-border)] rounded-lg px-3.5 py-2.5 flex items-center gap-2.5">
              {logoInput.trim() ? (
                <img
                  src={logoInput.trim()}
                  alt="Logo preview"
                  referrerPolicy="no-referrer"
                  className="h-7 max-w-[120px] object-contain rounded"
                />
              ) : faviconInput.trim() || faviconBlobPreviewRef.current ? (
                <img
                  src={faviconBlobPreviewRef.current || faviconInput.trim()}
                  alt="Favicon preview"
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 object-contain rounded"
                />
              ) : (
                <span className="w-7 h-7 rounded-lg bg-[var(--primary-light)] text-[var(--primary-text)] flex items-center justify-center font-bold text-sm">
                  {brandPreviewName.charAt(0).toUpperCase() || 'J'}
                </span>
              )}
              <span className="font-display text-lg font-extrabold text-[var(--primary-text)] truncate">
                {brandPreviewName}
              </span>
            </div>
          </div>
        </div>

        {/* Main Logo & 32x32 Favicon Uploaders */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Main Logo */}
          <div className="p-4 rounded-xl border border-[var(--card-border)] bg-[var(--surface-subtle)]/70 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-[var(--primary-color)]" aria-hidden="true" />
                <span>Main Logo (Header &amp; Footer)</span>
              </span>
              <span className="text-[11px] font-mono-tabular text-[var(--primary-text)] font-semibold">
                Cloudinary fit 320×96
              </span>
            </div>

            <label
              htmlFor="site-logo-file-input"
              onDragOver={(e) => {
                e.preventDefault();
                setLogoDragOver(true);
              }}
              onDragLeave={() => setLogoDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setLogoDragOver(false);
                const file = e.dataTransfer.files?.[0];
                if (file) void handleLogoUpload(file);
              }}
              className={`block rounded-lg border-2 border-dashed p-4 text-center transition-colors cursor-pointer ${
                logoDragOver
                  ? 'border-[var(--primary-color)] bg-[var(--primary-light)]/70'
                  : 'border-slate-300 bg-[var(--card-bg)] hover:border-[var(--primary-color)]'
              }`}
            >
              <input
                ref={logoFileRef}
                id="site-logo-file-input"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                disabled={logoUploading}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleLogoUpload(file);
                }}
                className="sr-only"
              />
              <UploadCloud
                className="w-6 h-6 text-[var(--primary-color)] mx-auto mb-1"
                aria-hidden="true"
              />
              <p className="text-xs font-semibold text-slate-800">
                {logoUploading
                  ? 'Uploading Main Logo to Cloudinary...'
                  : 'Drop logo image or click to upload'}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Transparent PNG or WebP recommended
              </p>
            </label>

            <div>
              <label
                htmlFor="site-logo-url-input"
                className="block text-[11px] font-semibold text-slate-600 mb-1"
              >
                Main Logo URL
              </label>
              <input
                id="site-logo-url-input"
                type="text"
                value={logoInput}
                onChange={(e) => setLogoInput(e.target.value)}
                placeholder="Auto-filled on upload or paste https://..."
                className="w-full px-3 py-2 text-xs font-mono-tabular bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
            </div>

            {logoInput.trim() && (
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-emerald-700 font-medium flex items-center gap-1">
                  <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Main logo active</span>
                </span>
                <button
                  type="button"
                  onClick={() => void handleRemoveLogo()}
                  disabled={savingBranding || logoUploading}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:text-rose-800 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" aria-hidden="true" />
                  <span>Remove Logo</span>
                </button>
              </div>
            )}
          </div>

          {/* Favicon 32x32 */}
          <div className="p-4 rounded-xl border border-[var(--card-border)] bg-[var(--surface-subtle)]/70 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="site-favicon-file-input"
                className="text-xs font-bold text-slate-800 flex items-center gap-1.5"
              >
                <Globe className="w-3.5 h-3.5 text-[var(--primary-color)]" aria-hidden="true" />
                <span>Browser Tab Favicon</span>
              </label>
              <span className="text-[11px] font-mono-tabular text-[var(--primary-text)] font-semibold">
                Auto-resized {FAVICON_TARGET_SIZE}×{FAVICON_TARGET_SIZE} px
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-3.5">
              <div className="flex flex-col items-center gap-1 shrink-0">
                <div
                  className="w-14 h-14 rounded-xl border-2 border-slate-300 bg-[var(--card-bg)] shadow-inner flex items-center justify-center p-2 overflow-hidden"
                  title="32x32 Favicon Preview"
                >
                  {faviconInput.trim() || faviconBlobPreviewRef.current ? (
                    <img
                      src={faviconBlobPreviewRef.current || faviconInput.trim()}
                      alt="Favicon preview"
                      referrerPolicy="no-referrer"
                      className="w-8 h-8 object-contain"
                    />
                  ) : (
                    <Globe className="w-6 h-6 text-slate-300" aria-hidden="true" />
                  )}
                </div>
                <span className="font-mono-tabular text-[10px] font-bold text-slate-500">
                  32×32 px
                </span>
              </div>

              <label
                htmlFor="site-favicon-file-input"
                onDragOver={(e) => {
                  e.preventDefault();
                  setFaviconDragOver(true);
                }}
                onDragLeave={() => setFaviconDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setFaviconDragOver(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) void handleFaviconUpload(file);
                }}
                className={`flex-1 w-full rounded-lg border-2 border-dashed p-3.5 text-center transition-colors cursor-pointer ${
                  faviconDragOver
                    ? 'border-[var(--primary-color)] bg-[var(--primary-light)]/70'
                    : 'border-slate-300 bg-[var(--card-bg)] hover:border-[var(--primary-color)]'
                }`}
              >
                <input
                  ref={faviconFileRef}
                  id="site-favicon-file-input"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/x-icon,image/vnd.microsoft.icon,image/svg+xml"
                  disabled={faviconUploading}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleFaviconUpload(file);
                  }}
                  className="sr-only"
                />
                <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-800">
                  <UploadCloud className="w-4 h-4 text-[var(--primary-color)]" aria-hidden="true" />
                  <span>
                    {faviconUploading
                      ? 'Resizing & Uploading...'
                      : 'Upload Favicon File'}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  PNG, JPG, WebP, or ICO
                </p>
              </label>
            </div>

            {faviconMeta && (
              <p className="text-[11px] font-mono-tabular text-slate-500">
                Resized: {formatFileBytes(faviconMeta.originalBytes)} →{' '}
                {formatFileBytes(faviconMeta.compressedBytes)} (32×32 px)
              </p>
            )}

            <div>
              <label
                htmlFor="site-favicon-url-input"
                className="block text-[11px] font-semibold text-slate-600 mb-1"
              >
                Favicon URL
              </label>
              <input
                id="site-favicon-url-input"
                type="text"
                value={faviconInput}
                onChange={(e) => setFaviconInput(e.target.value)}
                placeholder="Auto-filled on upload or paste https://..."
                className="w-full px-3 py-2 text-xs font-mono-tabular bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
            </div>

            {faviconInput.trim() && (
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-emerald-700 font-medium flex items-center gap-1">
                  <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Browser tab icon active</span>
                </span>
                <button
                  type="button"
                  onClick={() => void handleRemoveFavicon()}
                  disabled={savingBranding || faviconUploading}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:text-rose-800 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" aria-hidden="true" />
                  <span>Remove Favicon</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {brandingErr && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700"
          >
            {brandingErr}
          </div>
        )}

        {brandingMsg && (
          <div
            role="status"
            className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-center gap-2"
          >
            <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{brandingMsg}</span>
          </div>
        )}
      </form>
    </section>
  );
}
