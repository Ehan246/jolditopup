import { useEffect, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { Clock, Gamepad2, Loader2, Wrench } from 'lucide-react';
import { rtdb } from '../firebase';
import type { MaintenanceSettings } from '../types/store';
import {
  DEFAULT_MAINTENANCE_SETTINGS,
  DEFAULT_SITE_TITLE,
  normalizeMaintenanceSettings,
} from '../utils/adminLogic';

interface MaintenanceViewProps {
  siteTitle?: string;
  logoUrl?: string;
  faviconUrl?: string;
  maintenance?: MaintenanceSettings;
}

export function MaintenanceView({
  siteTitle: initialSiteTitle,
  logoUrl: initialLogoUrl,
  faviconUrl: initialFaviconUrl,
  maintenance: initialMaintenance,
}: MaintenanceViewProps) {
  const [maintenance, setMaintenance] = useState<MaintenanceSettings>(
    initialMaintenance ?? DEFAULT_MAINTENANCE_SETTINGS
  );
  const [loading, setLoading] = useState<boolean>(!initialMaintenance);
  const [siteTitle, setSiteTitle] = useState<string>(
    initialSiteTitle || DEFAULT_SITE_TITLE
  );
  const [logoUrl, setLogoUrl] = useState<string>(initialLogoUrl || '');
  const [faviconUrl, setFaviconUrl] = useState<string>(initialFaviconUrl || '');
  const [logoError, setLogoError] = useState(false);
  const [faviconError, setFaviconError] = useState(false);

  useEffect(() => {
    if (initialMaintenance) {
      setMaintenance(initialMaintenance);
      setLoading(false);
    }
  }, [initialMaintenance]);

  useEffect(() => {
    if (initialSiteTitle) setSiteTitle(initialSiteTitle);
  }, [initialSiteTitle]);

  useEffect(() => {
    if (initialLogoUrl !== undefined) {
      setLogoUrl(initialLogoUrl);
      setLogoError(false);
    }
  }, [initialLogoUrl]);

  useEffect(() => {
    if (initialFaviconUrl !== undefined) {
      setFaviconUrl(initialFaviconUrl);
      setFaviconError(false);
    }
  }, [initialFaviconUrl]);

  useEffect(() => {
    const maintenanceRef = ref(rtdb, 'settings/maintenance');
    const siteTitleRef = ref(rtdb, 'settings/siteTitle');
    const faviconRef = ref(rtdb, 'settings/faviconUrl');
    const logoRef = ref(rtdb, 'settings/logoUrl');

    const unsubMaintenance = onValue(
      maintenanceRef,
      (snapshot) => {
        const data = snapshot.exists() ? snapshot.val() : null;
        console.log('Maintenance data fetched:', data);
        setMaintenance(
          normalizeMaintenanceSettings(data, DEFAULT_MAINTENANCE_SETTINGS)
        );
        setLoading(false);
      },
      (error) => {
        console.warn('Maintenance RTDB read error:', error.message);
        setLoading(false);
      }
    );

    const unsubTitle = onValue(siteTitleRef, (snap) => {
      const val = snap.val();
      if (typeof val === 'string' && val.trim()) {
        setSiteTitle(val.trim());
      }
    });

    const unsubFavicon = onValue(faviconRef, (snap) => {
      const val = snap.val();
      if (typeof val === 'string' && val.trim()) {
        setFaviconUrl(val.trim());
        setFaviconError(false);
      }
    });

    const unsubLogo = onValue(logoRef, (snap) => {
      const val = snap.val();
      if (typeof val === 'string' && val.trim()) {
        setLogoUrl(val.trim());
        setLogoError(false);
      }
    });

    return () => {
      unsubMaintenance();
      unsubTitle();
      unsubFavicon();
      unsubLogo();
    };
  }, []);

  if (loading) {
    return (
      <div
        role="main"
        aria-label="Checking site availability"
        className="min-h-screen w-full bg-[var(--page-bg-dark)] text-slate-100 flex items-center justify-center px-4"
      >
        <div
          role="status"
          aria-live="polite"
          className="flex flex-col items-center gap-3 text-center"
        >
          <Loader2
            className="w-8 h-8 animate-spin text-[var(--primary-accent-light)]"
            aria-hidden="true"
          />
          <p className="text-sm font-medium text-slate-300">
            Checking site availability...
          </p>
        </div>
      </div>
    );
  }

  const brandName =
    (siteTitle || 'JoldiTopUp').split(/[—|–]/)[0]?.trim() || 'JoldiTopUp';
  const customMessage =
    maintenance.message && maintenance.message.trim().length > 0
      ? maintenance.message.trim()
      : 'We are upgrading the server. Back soon!';
  const estimatedReturn = (maintenance.estimatedReturn || '').trim();

  return (
    <div
      role="main"
      aria-label="Site under maintenance"
      className="min-h-screen w-full bg-[var(--page-bg-dark)] theme-page-dark text-slate-100 flex items-center justify-center px-4 py-10 relative overflow-hidden"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="absolute -top-28 left-1/2 -translate-x-1/2 w-[36rem] h-[22rem] rounded-full bg-[var(--primary-color)]/20 blur-3xl" />
        <div className="absolute -bottom-28 right-1/4 w-[28rem] h-[18rem] rounded-full bg-fuchsia-600/10 blur-3xl" />
      </div>

      <section className="relative z-10 w-full max-w-lg bg-[var(--card-bg-dark)]/95 border border-[var(--card-border-dark)] glass-modal-dark rounded-2xl shadow-2xl overflow-hidden">
        <div className="h-1 w-full theme-accent-bar" />

        <div className="p-7 sm:p-10 text-center space-y-6">
          {/* Site Logo + Brand Mark */}
          <div className="flex items-center justify-center gap-2.5">
            {logoUrl && !logoError ? (
              <img
                src={logoUrl}
                alt={brandName}
                className="h-9 max-w-[160px] object-contain rounded-md"
                onError={() => setLogoError(true)}
              />
            ) : faviconUrl && !faviconError ? (
              <img
                src={faviconUrl}
                alt={brandName}
                className="w-8 h-8 object-contain rounded-md"
                onError={() => setFaviconError(true)}
              />
            ) : (
              <span className="w-9 h-9 rounded-xl bg-[var(--primary-color)]/20 border border-[var(--primary-border)]/40 text-[var(--primary-accent-light)] flex items-center justify-center">
                <Gamepad2 className="w-5 h-5" aria-hidden="true" />
              </span>
            )}
            <span className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-white">
              {brandName}
            </span>
          </div>

          {/* Animated Gaming & Maintenance Icon */}
          <div className="relative w-20 h-20 mx-auto rounded-2xl bg-[var(--page-bg-dark)] border border-[var(--primary-border)]/35 flex items-center justify-center shadow-inner">
            <Gamepad2
              className="w-9 h-9 text-[var(--primary-accent-light)]"
              aria-hidden="true"
            />
            <span className="absolute -bottom-2 -right-2 w-9 h-9 rounded-xl bg-[var(--primary-color)] border border-[var(--primary-border)]/50 text-white flex items-center justify-center shadow-lg motion-safe:maintenance-wrench-motion motion-reduce:animate-none">
              <Wrench className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>

          <div className="space-y-3">
            <p className="text-[11px] font-bold uppercase tracking-widest text-[var(--primary-accent-light)]">
              Scheduled Maintenance
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white text-balance">
              We&apos;ll Be Back Soon
            </h1>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed whitespace-pre-line">
              {customMessage}
            </p>
          </div>

          {estimatedReturn && (
            <div className="pt-4 border-t border-[var(--card-border-dark)] flex items-center justify-center gap-2 text-xs sm:text-sm text-slate-300">
              <Clock
                className="w-4 h-4 text-[var(--primary-accent-light)] shrink-0"
                aria-hidden="true"
              />
              <span>Estimated return:</span>
              <span className="font-semibold text-white">
                {estimatedReturn}
              </span>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
