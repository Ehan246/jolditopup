import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Megaphone, X } from 'lucide-react';
import type { PopupSettings } from '../types/store';
import { isSafeHttpOrRelativeUrl } from '../utils/adminLogic';
import type { AppView } from './Navbar';

interface HomepagePopupProps {
  popup?: PopupSettings;
  onNavigate: (view: AppView) => void;
  onSelectProduct: (productId: string) => void;
}

const KNOWN_VIEWS = new Set<AppView>([
  'home',
  'cart',
  'profile',
  'orders',
  'wallet',
  'support',
]);

export function HomepagePopup({
  popup,
  onNavigate,
  onSelectProduct,
}: HomepagePopupProps) {
  const [dismissedKey, setDismissedKey] = useState<string>('');
  const [imageError, setImageError] = useState<boolean>(false);

  const popupSignature = useMemo(() => {
    if (!popup || !popup.isEnabled) return '';
    return `joldi_popup_${popup.title.trim()}_${popup.message.trim().slice(0, 60)}_${popup.imageUrl || ''}`;
  }, [popup]);

  const isSessionDismissed = useMemo(() => {
    if (!popupSignature) return true;
    if (dismissedKey === popupSignature) return true;
    try {
      return sessionStorage.getItem(popupSignature) === '1';
    } catch {
      return false;
    }
  }, [popupSignature, dismissedKey]);

  const isOpen = Boolean(popup?.isEnabled && popupSignature && !isSessionDismissed);

  useEffect(() => {
    setImageError(false);
  }, [popup?.imageUrl]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        try {
          sessionStorage.setItem(popupSignature, '1');
        } catch {
          // Ignore storage unavailability
        }
        setDismissedKey(popupSignature);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, popupSignature]);

  if (!isOpen || !popup) return null;

  const dismiss = () => {
    try {
      sessionStorage.setItem(popupSignature, '1');
    } catch {
      // Ignore storage unavailability
    }
    setDismissedKey(popupSignature);
  };

  const handleCta = () => {
    const target = (popup.ctaLink || '').trim();
    dismiss();
    if (!target) return;

    if (/^https?:\/\//i.test(target) && isSafeHttpOrRelativeUrl(target, false)) {
      const a = document.createElement('a');
      a.href = target;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
      return;
    }
    if (KNOWN_VIEWS.has(target as AppView)) {
      onNavigate(target as AppView);
      return;
    }
    onSelectProduct(target.replace(/^#/, ''));
  };

  const showCta = Boolean(popup.ctaLabel?.trim() && popup.ctaLink?.trim());

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="homepage-popup-title"
    >
      <div className="relative w-full max-w-md bg-[var(--card-bg-dark)] rounded-2xl border border-[var(--card-border-dark)] glass-modal-dark shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 text-slate-100">
        <button
          type="button"
          onClick={dismiss}
          aria-label="Close announcement popup"
          className="absolute top-3 right-3 z-10 w-8 h-8 rounded-full bg-slate-950/80 hover:bg-slate-950 text-white border border-white/15 flex items-center justify-center transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>

        {popup.imageUrl && !imageError && (
          <div className="w-full max-h-56 bg-[var(--page-bg-dark)] overflow-hidden">
            <img
              src={popup.imageUrl}
              alt={popup.title}
              className="w-full h-full max-h-56 object-cover"
              onError={() => setImageError(true)}
            />
          </div>
        )}

        <div className="p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--primary-color)]/20 border border-[var(--primary-border)]/45 text-[var(--primary-accent-light)] flex items-center justify-center shrink-0">
              <Megaphone className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--primary-accent-light)]">
                Store Notice
              </p>
              <h2
                id="homepage-popup-title"
                className="font-display text-lg font-bold text-white leading-snug"
              >
                {popup.title}
              </h2>
            </div>
          </div>

          <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-line">
            {popup.message}
          </p>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={dismiss}
              className="px-4 py-2 text-xs font-semibold text-slate-300 hover:text-white hover:bg-[var(--surface-subtle-dark)] rounded-lg transition-colors cursor-pointer"
            >
              Close
            </button>
            {showCta && (
              <button
                type="button"
                onClick={handleCta}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-[var(--primary-on)] text-xs font-bold rounded-full transition-colors cursor-pointer"
              >
                <span>{popup.ctaLabel}</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
