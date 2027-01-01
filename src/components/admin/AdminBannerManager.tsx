import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Edit3,
  ExternalLink,
  Image as ImageIcon,
  Plus,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { deleteBannerStorageAsset } from '../../services/realtimeCmsService';
import { uploadBannerToCloudinary } from '../../services/cloudinaryService';
import type { HeroSlide } from '../../types/store';
import { validateBannerInput } from '../../utils/adminLogic';
import {
  BANNER_TARGET_HEIGHT,
  BANNER_TARGET_WIDTH,
  evaluateBannerAspectRatio,
  formatFileBytes,
  inspectBannerImageFile,
  type BannerAspectCheck,
} from '../../utils/bannerImage';

interface AdminBannerManagerProps {
  banners: HeroSlide[];
  onSaveBanners: (nextBanners: HeroSlide[]) => Promise<void>;
  onDeleteBanner: (banner: HeroSlide, remaining: HeroSlide[]) => Promise<void>;
  onNotifyToast?: (message: string) => void;
}

interface BannerFormState {
  id: string;
  imageUrl: string;
  storagePath: string;
  redirectLink: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
}

interface UploadMeta {
  originalBytes: number;
  width: number;
  height: number;
  localPreviewUrl: string;
  aspectCheck: BannerAspectCheck | null;
}

interface ImageDimensions {
  width: number;
  height: number;
}

const EMPTY_FORM: BannerFormState = {
  id: '',
  imageUrl: '',
  storagePath: '',
  redirectLink: '',
  title: '',
  subtitle: '',
  ctaLabel: '',
};

export function AdminBannerManager({
  banners,
  onSaveBanners,
  onDeleteBanner,
  onNotifyToast,
}: AdminBannerManagerProps) {
  const [quickForm, setQuickForm] = useState<BannerFormState>(EMPTY_FORM);
  const [quickMeta, setQuickMeta] = useState<UploadMeta | null>(null);
  const [quickUrlDims, setQuickUrlDims] = useState<ImageDimensions | null>(null);
  const [quickDragOver, setQuickDragOver] = useState(false);
  const [quickUploading, setQuickUploading] = useState(false);
  const [quickProgress, setQuickProgress] = useState<number>(0);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [modalForm, setModalForm] = useState<BannerFormState>(EMPTY_FORM);
  const [modalMeta, setModalMeta] = useState<UploadMeta | null>(null);
  const [modalUrlDims, setModalUrlDims] = useState<ImageDimensions | null>(null);
  const [modalDragOver, setModalDragOver] = useState(false);
  const [modalUploading, setModalUploading] = useState(false);
  const [modalProgress, setModalProgress] = useState<number>(0);

  const [bannerDims, setBannerDims] = useState<Record<string, ImageDimensions>>({});

  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const quickFileRef = useRef<HTMLInputElement | null>(null);
  const modalFileRef = useRef<HTMLInputElement | null>(null);
  const quickPreviewRef = useRef<string | null>(null);
  const modalPreviewRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (quickPreviewRef.current) URL.revokeObjectURL(quickPreviewRef.current);
      if (modalPreviewRef.current) URL.revokeObjectURL(modalPreviewRef.current);
    };
  }, []);

  const clearQuickDraft = async (deleteUploadedAsset = false) => {
    if (deleteUploadedAsset && quickForm.storagePath) {
      await deleteBannerStorageAsset({
        storagePath: quickForm.storagePath,
        imageUrl: quickForm.imageUrl,
      }).catch(() => {});
    }
    if (quickPreviewRef.current) {
      URL.revokeObjectURL(quickPreviewRef.current);
      quickPreviewRef.current = null;
    }
    setQuickForm(EMPTY_FORM);
    setQuickMeta(null);
    setQuickUrlDims(null);
    setQuickProgress(0);
    if (quickFileRef.current) quickFileRef.current.value = '';
  };

  const handleFileSelected = async (file: File, target: 'quick' | 'modal') => {
    setErrorMsg(null);
    setSuccessMsg(null);

    const setUploading = target === 'quick' ? setQuickUploading : setModalUploading;
    const setProgress = target === 'quick' ? setQuickProgress : setModalProgress;
    const setForm = target === 'quick' ? setQuickForm : setModalForm;
    const setMeta = target === 'quick' ? setQuickMeta : setModalMeta;
    const setUrlDims = target === 'quick' ? setQuickUrlDims : setModalUrlDims;
    const previewTracker = target === 'quick' ? quickPreviewRef : modalPreviewRef;

    setUploading(true);
    setProgress(0);
    setUrlDims(null);

    try {
      const inspected = await inspectBannerImageFile(file);
      if (previewTracker.current) {
        URL.revokeObjectURL(previewTracker.current);
      }
      previewTracker.current = inspected.previewUrl;

      setMeta({
        originalBytes: inspected.originalBytes,
        width: inspected.width,
        height: inspected.height,
        localPreviewUrl: inspected.previewUrl,
        aspectCheck: inspected.aspectCheck,
      });

      const draftId =
        target === 'modal' && editingId
          ? editingId
          : `banner-${Date.now()}`;

      // Upload original image as-is to Cloudinary (no cropping or resizing transform)
      const uploaded = await uploadBannerToCloudinary(
        file,
        (pct) => setProgress(pct)
      );

      if (uploaded.width > 0 && uploaded.height > 0) {
        setMeta((prev) =>
          prev
            ? {
                ...prev,
                width: uploaded.width,
                height: uploaded.height,
                originalBytes: uploaded.bytes || prev.originalBytes,
                aspectCheck: evaluateBannerAspectRatio(uploaded.width, uploaded.height),
              }
            : prev
        );
      }

      setForm((prev) => ({
        ...prev,
        id: prev.id || draftId,
        imageUrl: uploaded.imageUrl,
        storagePath: uploaded.publicId,
      }));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to upload banner image to Cloudinary.'
      );
    } finally {
      setUploading(false);
    }
  };

  const handleQuickSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (quickUploading) {
      setErrorMsg('Wait for the banner image upload to finish.');
      return;
    }

    const check = validateBannerInput(
      quickForm.imageUrl,
      quickForm.redirectLink,
      quickForm.title
    );
    if (!check.valid) {
      setErrorMsg(check.error ?? 'Upload a banner image before saving.');
      return;
    }

    const newBanner: HeroSlide = {
      id: quickForm.id || `banner-${Date.now()}`,
      imageUrl: quickForm.imageUrl.trim(),
      storagePath: quickForm.storagePath.trim() || undefined,
      redirectLink: quickForm.redirectLink.trim() || undefined,
      title: quickForm.title.trim() || undefined,
      subtitle: quickForm.subtitle.trim() || undefined,
      ctaLabel: quickForm.ctaLabel.trim() || undefined,
      createdAtMs: Date.now(),
    };

    setSaving(true);
    try {
      await onSaveBanners([...banners, newBanner]);
      await clearQuickDraft(false);
      const msg =
        'Banner uploaded and published live to the homepage slider.';
      setSuccessMsg(msg);
      onNotifyToast?.('Homepage banner added to slider.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save banner.');
    } finally {
      setSaving(false);
    }
  };

  const openEditModal = (banner: HeroSlide) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (modalPreviewRef.current) {
      URL.revokeObjectURL(modalPreviewRef.current);
      modalPreviewRef.current = null;
    }
    setModalMeta(null);
    setModalUrlDims(null);
    setModalProgress(0);
    setEditingId(banner.id);
    setModalForm({
      id: banner.id,
      imageUrl: banner.imageUrl,
      storagePath: banner.storagePath ?? '',
      redirectLink: banner.redirectLink ?? banner.targetProductId ?? '',
      title: banner.title ?? '',
      subtitle: banner.subtitle ?? '',
      ctaLabel: banner.ctaLabel ?? '',
    });
    setModalOpen(true);
  };

  const handleModalSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (modalUploading) {
      setErrorMsg('Wait for the banner upload to finish.');
      return;
    }

    const check = validateBannerInput(
      modalForm.imageUrl,
      modalForm.redirectLink,
      modalForm.title
    );
    if (!check.valid) {
      setErrorMsg(check.error ?? 'Check banner fields.');
      return;
    }

    const existing = banners.find((b) => b.id === editingId);
    const updatedSlide: HeroSlide = {
      id: editingId || `banner-${Date.now()}`,
      imageUrl: modalForm.imageUrl.trim(),
      storagePath: modalForm.storagePath.trim() || undefined,
      redirectLink: modalForm.redirectLink.trim() || undefined,
      title: modalForm.title.trim() || undefined,
      subtitle: modalForm.subtitle.trim() || undefined,
      ctaLabel: modalForm.ctaLabel.trim() || undefined,
      eyebrow: existing?.eyebrow,
      createdAtMs: existing?.createdAtMs ?? Date.now(),
    };

    const nextBanners = editingId
      ? banners.map((b) => (b.id === editingId ? updatedSlide : b))
      : [...banners, updatedSlide];

    setSaving(true);
    try {
      await onSaveBanners(nextBanners);
      if (
        existing?.storagePath &&
        existing.storagePath !== updatedSlide.storagePath
      ) {
        await deleteBannerStorageAsset(existing).catch(() => {});
      }
      setModalOpen(false);
      setSuccessMsg('Homepage banner updated live.');
      onNotifyToast?.('Homepage banner updated live.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save banner.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (banner: HeroSlide) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setDeletingId(banner.id);
    try {
      const remaining = banners.filter((b) => b.id !== banner.id);
      await onDeleteBanner(banner, remaining);
      setConfirmDeleteId(null);
      setSuccessMsg('Banner removed from the homepage slider.');
      onNotifyToast?.('Homepage banner deleted.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to delete banner.'
      );
    } finally {
      setDeletingId(null);
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= banners.length) return;
    const copy = [...banners];
    const [item] = copy.splice(index, 1);
    copy.splice(targetIdx, 0, item);
    setSaving(true);
    setErrorMsg(null);
    try {
      await onSaveBanners(copy);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to reorder banners.'
      );
    } finally {
      setSaving(false);
    }
  };

  const quickPreviewSrc =
    quickMeta?.localPreviewUrl || quickForm.imageUrl.trim() || '';
  const modalPreviewSrc =
    modalMeta?.localPreviewUrl || modalForm.imageUrl.trim() || '';

  const quickWidth = quickMeta?.width || quickUrlDims?.width || 0;
  const quickHeight = quickMeta?.height || quickUrlDims?.height || 0;
  const quickAspectCheck =
    quickMeta?.aspectCheck ??
    (quickWidth > 0 && quickHeight > 0
      ? evaluateBannerAspectRatio(quickWidth, quickHeight)
      : null);

  const modalWidth = modalMeta?.width || modalUrlDims?.width || 0;
  const modalHeight = modalMeta?.height || modalUrlDims?.height || 0;
  const modalAspectCheck =
    modalMeta?.aspectCheck ??
    (modalWidth > 0 && modalHeight > 0
      ? evaluateBannerAspectRatio(modalWidth, modalHeight)
      : null);

  return (
    <div className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl p-5 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-lg bg-[var(--primary-light)] text-[var(--primary-text)] flex items-center justify-center">
            <ImageIcon className="w-4 h-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Banner Management ({banners.length})
            </h2>
            <p className="text-xs text-slate-500">
              Upload banners as-is preserving their original aspect ratio (recommended{' '}
              <span className="font-mono-tabular font-semibold text-slate-700">
                3.2:1
              </span>
              , e.g.{' '}
              <span className="font-mono-tabular font-semibold text-slate-700">
                {BANNER_TARGET_WIDTH}×{BANNER_TARGET_HEIGHT}
              </span>
              ) and publish live to the homepage slider.
            </p>
          </div>
        </div>
      </div>

      {/* Drag & Drop + File Upload Form */}
      <form
        onSubmit={handleQuickSave}
        className="rounded-xl border border-[var(--card-border)] bg-[var(--surface-subtle)]/70 p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-slate-900">
            Upload New Slider Banner
          </p>
          <span className="text-xs font-mono-tabular text-slate-500">
            Original size preserved · Recommended 3.2:1 · JPG / PNG / WebP
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left Column: Drag & Drop File Upload */}
          <div className="lg:col-span-6 flex flex-col justify-between space-y-3">
            <div>
              <p className="text-xs font-semibold text-slate-700 mb-1">
                Select or Drop Banner Image
              </p>
              <label
                htmlFor="banner-file-upload"
                onDragOver={(e) => {
                  e.preventDefault();
                  setQuickDragOver(true);
                }}
                onDragLeave={() => setQuickDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setQuickDragOver(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) void handleFileSelected(file, 'quick');
                }}
                className={`block rounded-xl border-2 border-dashed p-6 text-center transition-colors cursor-pointer ${
                  quickDragOver
                    ? 'border-[var(--primary-color)] bg-[var(--primary-light)]/80'
                    : 'border-slate-300 bg-[var(--card-bg)] hover:border-[var(--primary-color)]'
                }`}
              >
                <input
                  ref={quickFileRef}
                  id="banner-file-upload"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleFileSelected(file, 'quick');
                  }}
                  className="sr-only"
                />
                <UploadCloud
                  className="w-8 h-8 text-[var(--primary-color)] mx-auto mb-2"
                  aria-hidden="true"
                />
                <p className="text-sm font-semibold text-slate-800">
                  {quickUploading
                    ? 'Uploading to Cloudinary...'
                    : 'Drop image here or click to browse'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Uploads the original image as-is to Cloudinary (no auto-cropping or resizing). Recommended ratio: 3.2:1.
                </p>
              </label>
            </div>

            {quickUploading && (
              <div className="space-y-1.5" role="status">
                <div className="flex items-center justify-between text-xs font-medium text-slate-700">
                  <span>Uploading original image to Cloudinary...</span>
                  <span className="font-mono-tabular">{quickProgress}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className="h-full bg-[var(--primary-color)] transition-all duration-200"
                    style={{ width: `${Math.max(8, quickProgress)}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Instant Thumbnail Preview (Right Next to Upload Box) */}
          <div className="lg:col-span-6 flex flex-col justify-between p-4 rounded-xl border border-[var(--card-border)] glass-card bg-[var(--card-bg)]">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-[var(--primary-color)]" aria-hidden="true" />
                <span>Uploaded Banner Thumbnail</span>
              </span>
              <span className="font-mono-tabular text-[10px] font-bold px-2 py-0.5 rounded bg-[var(--primary-light)] text-[var(--primary-text)] border border-[var(--primary-border-soft)]/60">
                {quickAspectCheck
                  ? `${quickAspectCheck.width}×${quickAspectCheck.height} (${quickAspectCheck.ratioLabel})`
                  : `Rec. 3.2:1 (${BANNER_TARGET_WIDTH}×${BANNER_TARGET_HEIGHT})`}
              </span>
            </div>

            {quickPreviewSrc ? (
              <div className="space-y-2">
                <div className="w-full aspect-[16/5] rounded-lg overflow-hidden border border-[var(--card-border)] bg-slate-950 shadow-sm relative flex items-center justify-center">
                  <img
                    src={quickPreviewSrc}
                    alt="Uploaded banner thumbnail preview"
                    referrerPolicy="no-referrer"
                    onLoad={(e) => {
                      if (!quickMeta) {
                        const img = e.currentTarget;
                        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                          setQuickUrlDims({
                            width: img.naturalWidth,
                            height: img.naturalHeight,
                          });
                        }
                      }
                    }}
                    className="w-full h-full object-contain"
                  />
                  {quickWidth > 0 && quickHeight > 0 && (
                    <div className="absolute top-2 right-2 bg-slate-950/80 backdrop-blur-xs text-white text-[10px] font-mono-tabular px-2 py-0.5 rounded">
                      {quickWidth}×{quickHeight}
                    </div>
                  )}
                </div>

                {quickAspectCheck?.isFarFromRecommended && quickAspectCheck.message && (
                  <div
                    role="status"
                    data-testid="quick-banner-aspect-warning"
                    className="p-2.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-[11px] leading-snug flex items-start gap-2"
                  >
                    <AlertTriangle
                      className="w-4 h-4 text-amber-600 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span>{quickAspectCheck.message}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span
                    className={`font-semibold flex items-center gap-1 ${
                      quickUploading
                        ? 'text-slate-600'
                        : quickForm.imageUrl.trim()
                          ? 'text-emerald-700'
                          : 'text-slate-600'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {quickUploading
                        ? 'Uploading original image...'
                        : 'Original Image Ready (no auto-crop)'}
                    </span>
                  </span>
                  {quickMeta && (
                    <span className="font-mono-tabular text-slate-500">
                      Original: {quickMeta.width}×{quickMeta.height} ·{' '}
                      {formatFileBytes(quickMeta.originalBytes)}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-6 border border-dashed border-[var(--card-border)] rounded-lg text-center bg-[var(--surface-subtle)]/50 min-h-[140px]">
                <ImageIcon className="w-8 h-8 text-slate-300 mb-2" aria-hidden="true" />
                <p className="text-xs font-semibold text-slate-700">
                  Original image preview appears here
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5 max-w-xs">
                  Upload or drop an image on the left to preview the original image and check its aspect ratio before saving.
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="quick-banner-url"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Uploaded Image URL (or paste direct URL)
            </label>
            <input
              id="quick-banner-url"
              type="text"
              value={quickForm.imageUrl}
              onChange={(e) => {
                if (quickPreviewRef.current) {
                  URL.revokeObjectURL(quickPreviewRef.current);
                  quickPreviewRef.current = null;
                }
                setQuickMeta(null);
                setQuickUrlDims(null);
                setQuickForm((prev) => ({
                  ...prev,
                  imageUrl: e.target.value,
                  storagePath: '',
                }));
              }}
              placeholder="Auto-filled after upload, or paste https://..."
              className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
            />
          </div>

          <div>
            <label
              htmlFor="quick-banner-redirect"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Redirect Link (Optional)
            </label>
            <input
              id="quick-banner-redirect"
              type="text"
              value={quickForm.redirectLink}
              onChange={(e) =>
                setQuickForm((prev) => ({ ...prev, redirectLink: e.target.value }))
              }
              placeholder="e.g. ff-diamond-bd or https://example.com/offer"
              className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="quick-banner-title"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Optional Overlay Headline
            </label>
            <input
              id="quick-banner-title"
              type="text"
              value={quickForm.title}
              onChange={(e) =>
                setQuickForm((prev) => ({ ...prev, title: e.target.value }))
              }
              placeholder="Leave blank for pure image banner"
              className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
            />
          </div>

          <div>
            <label
              htmlFor="quick-banner-cta"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Optional Button Label
            </label>
            <input
              id="quick-banner-cta"
              type="text"
              value={quickForm.ctaLabel}
              onChange={(e) =>
                setQuickForm((prev) => ({ ...prev, ctaLabel: e.target.value }))
              }
              placeholder="e.g. Order Now"
              className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
          {(quickForm.imageUrl || quickMeta) && (
            <button
              type="button"
              disabled={saving || quickUploading}
              onClick={() => void clearQuickDraft(true)}
              className="px-3.5 py-2 bg-[var(--card-bg)] border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
            >
              Discard Upload
            </button>
          )}
          <button
            type="submit"
            disabled={saving || quickUploading || !quickForm.imageUrl.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] disabled:opacity-50 text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>{saving ? 'Saving Banner...' : 'Save Banner to Slider'}</span>
          </button>
        </div>
      </form>

      {errorMsg && !modalOpen && (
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
          <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Existing Banners List */}
      {banners.length === 0 ? (
        <div className="p-8 rounded-xl border border-dashed border-slate-300 text-center space-y-1">
          <p className="text-sm font-medium text-slate-700">
            No homepage banners active.
          </p>
          <p className="text-xs text-slate-500">
            Drop or upload a banner above to display it in the homepage slider.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {banners.map((banner, idx) => {
            const link = banner.redirectLink || banner.targetProductId;
            const isDeleting = deletingId === banner.id;
            const dimsKey = `${banner.id}::${banner.imageUrl}`;
            const dims = bannerDims[dimsKey];
            const bannerAspectCheck = dims
              ? evaluateBannerAspectRatio(dims.width, dims.height)
              : null;
            return (
              <article
                key={banner.id}
                className="p-3.5 rounded-xl border border-[var(--card-border)] glass-card bg-[var(--card-bg)] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-44 sm:w-56 aspect-[16/5] rounded-lg overflow-hidden bg-slate-950 shrink-0 border border-[var(--card-border)] relative shadow-xs flex items-center justify-center">
                    <img
                      src={banner.imageUrl}
                      alt={banner.title || `Banner ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      onLoad={(e) => {
                        const img = e.currentTarget;
                        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                          setBannerDims((prev) => {
                            const existing = prev[dimsKey];
                            if (
                              existing?.width === img.naturalWidth &&
                              existing?.height === img.naturalHeight
                            ) {
                              return prev;
                            }
                            return {
                              ...prev,
                              [dimsKey]: {
                                width: img.naturalWidth,
                                height: img.naturalHeight,
                              },
                            };
                          });
                        }
                      }}
                      className="w-full h-full object-contain"
                    />
                    {dims && (
                      <div className="absolute bottom-1 right-1 bg-slate-950/80 backdrop-blur-xs text-white text-[9px] font-mono-tabular px-1.5 py-0.5 rounded">
                        {dims.width}×{dims.height}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {banner.title || `Slider Banner #${idx + 1}`}
                      </p>
                      {bannerAspectCheck?.isFarFromRecommended && (
                        <span
                          title={bannerAspectCheck.message}
                          className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-300 px-1.5 py-0.5 rounded"
                        >
                          <AlertTriangle className="w-3 h-3 text-amber-600" aria-hidden="true" />
                          <span>Ratio {bannerAspectCheck.ratioLabel}</span>
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-mono-tabular text-slate-500 truncate max-w-md">
                      {banner.storagePath ? `Storage: ${banner.storagePath}` : banner.imageUrl}
                    </p>
                    <p className="text-xs text-slate-600 flex items-center gap-1 truncate">
                      <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        {link ? `Redirects to: ${link}` : 'No redirect link'}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={saving || isDeleting || idx === 0}
                    onClick={() => void handleMove(idx, -1)}
                    aria-label={`Move banner ${idx + 1} up`}
                    className="p-1.5 bg-[var(--card-bg)] border border-[var(--card-border)] hover:bg-slate-100 disabled:opacity-40 text-slate-700 rounded-lg cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={saving || isDeleting || idx === banners.length - 1}
                    onClick={() => void handleMove(idx, 1)}
                    aria-label={`Move banner ${idx + 1} down`}
                    className="p-1.5 bg-[var(--card-bg)] border border-[var(--card-border)] hover:bg-slate-100 disabled:opacity-40 text-slate-700 rounded-lg cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={() => openEditModal(banner)}
                    aria-label={`Edit banner ${idx + 1}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[var(--card-bg)] border border-[var(--card-border)] hover:border-[var(--primary-border-soft)] text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Edit</span>
                  </button>
                  {confirmDeleteId === banner.id ? (
                    <span className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => void handleDelete(banner)}
                        className="px-2.5 py-1.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold rounded-lg cursor-pointer"
                      >
                        {isDeleting ? 'Deleting...' : 'Confirm Delete'}
                      </button>
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1.5 bg-slate-100 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
                      >
                        Cancel
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={() => setConfirmDeleteId(banner.id)}
                      aria-label={`Delete banner ${idx + 1}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[var(--card-bg)] border border-[var(--card-border)] hover:border-rose-300 text-rose-600 text-xs font-semibold rounded-lg cursor-pointer"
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
      )}

      {/* Edit Existing Banner Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="banner-modal-title"
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
        >
          <div className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-modal rounded-2xl max-w-lg w-full p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <h3
                id="banner-modal-title"
                className="font-display text-lg font-bold text-slate-900"
              >
                Edit Homepage Banner
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close banner dialog"
                className="p-1.5 text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleModalSave} className="mt-4 space-y-4">
              <label
                htmlFor="modal-banner-file-upload"
                onDragOver={(e) => {
                  e.preventDefault();
                  setModalDragOver(true);
                }}
                onDragLeave={() => setModalDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setModalDragOver(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) void handleFileSelected(file, 'modal');
                }}
                className={`block rounded-xl border-2 border-dashed p-4 text-center transition-colors cursor-pointer ${
                  modalDragOver
                    ? 'border-[var(--primary-color)] bg-[var(--primary-light)]'
                    : 'border-slate-300 bg-[var(--surface-subtle)] hover:border-[var(--primary-color)]'
                }`}
              >
                <input
                  ref={modalFileRef}
                  id="modal-banner-file-upload"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleFileSelected(file, 'modal');
                  }}
                  className="sr-only"
                />
                <UploadCloud
                  className="w-6 h-6 text-[var(--primary-color)] mx-auto mb-1"
                  aria-hidden="true"
                />
                <p className="text-xs font-semibold text-slate-800">
                  Replace banner image (uploads original as-is, no auto-crop)
                </p>
              </label>

              {modalUploading && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs text-slate-700">
                    <span>Uploading original image to Cloudinary...</span>
                    <span className="font-mono-tabular">{modalProgress}%</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full bg-[var(--primary-color)]"
                      style={{ width: `${Math.max(8, modalProgress)}%` }}
                    />
                  </div>
                </div>
              )}

              {modalPreviewSrc && (
                <div className="space-y-2">
                  <div className="w-full aspect-[16/5] rounded-xl overflow-hidden border border-[var(--card-border)] bg-slate-950 relative flex items-center justify-center">
                    <img
                      src={modalPreviewSrc}
                      alt="Banner preview"
                      referrerPolicy="no-referrer"
                      onLoad={(e) => {
                        if (!modalMeta) {
                          const img = e.currentTarget;
                          if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                            setModalUrlDims({
                              width: img.naturalWidth,
                              height: img.naturalHeight,
                            });
                          }
                        }
                      }}
                      className="w-full h-full object-contain"
                    />
                    {modalWidth > 0 && modalHeight > 0 && (
                      <div className="absolute top-2 right-2 bg-slate-950/80 backdrop-blur-xs text-white text-[10px] font-mono-tabular px-2 py-0.5 rounded">
                        {modalWidth}×{modalHeight}
                      </div>
                    )}
                  </div>
                  {modalAspectCheck?.isFarFromRecommended && modalAspectCheck.message && (
                    <div
                      role="status"
                      data-testid="modal-banner-aspect-warning"
                      className="p-2.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-[11px] leading-snug flex items-start gap-2"
                    >
                      <AlertTriangle
                        className="w-4 h-4 text-amber-600 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>{modalAspectCheck.message}</span>
                    </div>
                  )}
                  {modalMeta && (
                    <p className="text-[11px] font-mono-tabular text-slate-500">
                      Original: {modalMeta.width}×{modalMeta.height} ·{' '}
                      {formatFileBytes(modalMeta.originalBytes)} (no auto-crop)
                    </p>
                  )}
                </div>
              )}

              <div>
                <label
                  htmlFor="banner-image-url"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Banner Image URL
                </label>
                <input
                  id="banner-image-url"
                  type="text"
                  value={modalForm.imageUrl}
                  onChange={(e) => {
                    if (modalPreviewRef.current) {
                      URL.revokeObjectURL(modalPreviewRef.current);
                      modalPreviewRef.current = null;
                    }
                    setModalMeta(null);
                    setModalUrlDims(null);
                    setModalForm((prev) => ({
                      ...prev,
                      imageUrl: e.target.value,
                    }));
                  }}
                  placeholder="https://... or /src/assets/images/..."
                  className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                />
              </div>

              <div>
                <label
                  htmlFor="banner-redirect-link"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Redirect Link (Optional)
                </label>
                <input
                  id="banner-redirect-link"
                  type="text"
                  value={modalForm.redirectLink}
                  onChange={(e) =>
                    setModalForm((prev) => ({
                      ...prev,
                      redirectLink: e.target.value,
                    }))
                  }
                  placeholder="e.g. ff-diamond-bd or https://example.com/offer"
                  className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-slate-100">
                <div>
                  <label
                    htmlFor="banner-title-input"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Headline (Optional)
                  </label>
                  <input
                    id="banner-title-input"
                    type="text"
                    value={modalForm.title}
                    onChange={(e) =>
                      setModalForm((prev) => ({ ...prev, title: e.target.value }))
                    }
                    placeholder="Optional overlay heading"
                    className="w-full px-3 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="banner-cta-input"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Button Text (Optional)
                  </label>
                  <input
                    id="banner-cta-input"
                    type="text"
                    value={modalForm.ctaLabel}
                    onChange={(e) =>
                      setModalForm((prev) => ({
                        ...prev,
                        ctaLabel: e.target.value,
                      }))
                    }
                    placeholder="e.g. Order Now"
                    className="w-full px-3 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="banner-subtitle-input"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Short Caption (Optional)
                </label>
                <input
                  id="banner-subtitle-input"
                  type="text"
                  value={modalForm.subtitle}
                  onChange={(e) =>
                    setModalForm((prev) => ({
                      ...prev,
                      subtitle: e.target.value,
                    }))
                  }
                  placeholder="Optional description text shown over headline"
                  className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                />
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700"
                >
                  {errorMsg}
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || modalUploading}
                  className="px-5 py-2 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] disabled:opacity-50 text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Banner'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
