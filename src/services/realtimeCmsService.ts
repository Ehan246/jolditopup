import { get, onValue, ref, remove, set, update } from 'firebase/database';
import {
  deleteObject,
  getDownloadURL,
  ref as storageRef,
  uploadBytesResumable,
} from 'firebase/storage';
import {
  EMONPAY_DEPOSIT_DEFAULTS,
  normalizeEmonPayDeposit,
  type EmonPayDepositConfig,
} from '../utils/emonpayDeposit';
import { DEFAULT_CATEGORIES, HERO_SLIDES } from '../data/catalog';
import { rtdb, storage } from '../firebase';
import {
  clearCachedBanners,
  clearCachedCatalog,
  clearCachedCategories,
  clearCachedGlassEffect,
  clearCachedMaintenance,
  clearCachedSeoSettings,
  clearCachedSiteSettings,
} from '../utils/storefrontCache';
import type {
  AutomatedGatewaySettings,
  DepositMethodConfig,
  FooterSettings,
  GameDescriptionSettings,
  GeneralSettings,
  GlassEffectSettings,
  HeroSlide,
  MaintenanceSettings,
  NoticeBarSettings,
  PaymentMethodConfig,
  PolicyPagesSettings,
  PopupSettings,
  SeoSettings,
  SiteSettings,
  StoreCategory,
  SupportSettings,
  TopupPackage,
  TopupProduct,
} from '../types/store';
import {
  DEFAULT_FOOTER_SETTINGS,
  DEFAULT_GAME_DESCRIPTION,
  DEFAULT_GENERAL_SETTINGS,
  DEFAULT_GLASS_EFFECT,
  DEFAULT_MAINTENANCE_SETTINGS,
  DEFAULT_NOTICE_BAR,
  DEFAULT_PAYMENT_GATEWAY_CONFIG,
  DEFAULT_POLICY_PAGES,
  DEFAULT_POPUP_SETTINGS,
  DEFAULT_SEO_SETTINGS,
  DEFAULT_SITE_TITLE,
  DEFAULT_SUPPORT_SETTINGS,
  DEFAULT_THEME_COLOR,
  normalizeCategoriesRtdb,
  normalizeGameDescriptionSettings,
  normalizeGlassEffect,
  normalizeHexColor,
  normalizeMaintenanceSettings,
  normalizePoliciesSettings,
  normalizeRealtimeBanners,
  normalizeRealtimeGames,
  normalizeSeoSettings,
  normalizeSiteSettings,
  serializeBannerForRtdb,
  serializeCategoriesForRtdb,
  serializeGameForRtdb,
  serializePackagesForRtdb,
} from '../utils/adminLogic';
import {
  DEFAULT_DEPOSIT_METHODS,
  DEFAULT_PAYMENT_METHODS,
  normalizeDepositMethodsRtdb,
  normalizePaymentMethodsRtdb,
} from '../utils/paymentGatewayUtils';

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  siteTitle: DEFAULT_SITE_TITLE,
  logoUrl: '',
  faviconUrl: '',
  banners: HERO_SLIDES,
  noticeBar: DEFAULT_NOTICE_BAR,
  popup: DEFAULT_POPUP_SETTINGS,
  footer: DEFAULT_FOOTER_SETTINGS,
  support: DEFAULT_SUPPORT_SETTINGS,
  paymentGateways: DEFAULT_PAYMENT_GATEWAY_CONFIG,
  general: DEFAULT_GENERAL_SETTINGS,
  maintenance: DEFAULT_MAINTENANCE_SETTINGS,
  policies: DEFAULT_POLICY_PAGES,
  gameDescription: DEFAULT_GAME_DESCRIPTION,
  themeColor: DEFAULT_THEME_COLOR,
  glassEffect: DEFAULT_GLASS_EFFECT,
  seo: DEFAULT_SEO_SETTINGS,
};

function mapRtdbError(error: unknown, node: string): Error {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.toLowerCase().includes('permission_denied')) {
    return new Error(
      `Firebase Realtime Database permission denied on "${node}". Ensure your RTDB rules allow admins to write to "${node}".`
    );
  }
  return new Error(
    raw || `Unable to update "${node}" in Firebase Realtime Database.`
  );
}

function mapStorageError(error: unknown, action: string): Error {
  const raw = error instanceof Error ? error.message : String(error);
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';
  if (code === 'storage/unauthorized' || raw.toLowerCase().includes('unauthorized')) {
    return new Error(
      `Firebase Storage permission denied while trying to ${action}. Update your Firebase Storage rules to allow authenticated admin uploads/deletes under "banners/".`
    );
  }
  return new Error(raw || `Unable to ${action} in Firebase Storage.`);
}

export function isFirebaseStorageUrl(url: string): boolean {
  const lower = url.trim().toLowerCase();
  return (
    lower.startsWith('gs://') ||
    lower.includes('firebasestorage.googleapis.com') ||
    lower.includes('firebasestorage.app')
  );
}

export async function uploadBannerImageToStorage(
  blob: Blob,
  bannerId: string,
  onProgress?: (percent: number) => void
): Promise<{ imageUrl: string; storagePath: string }> {
  const safeId = bannerId.replace(/[^a-z0-9_-]/gi, '').slice(0, 40) || 'banner';
  const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
  const path = `banners/${safeId}_${Date.now()}.${ext}`;
  const fileRef = storageRef(storage, path);

  try {
    const task = uploadBytesResumable(fileRef, blob, {
      contentType: blob.type || 'image/jpeg',
      cacheControl: 'public, max-age=31536000',
    });

    await new Promise<void>((resolve, reject) => {
      task.on(
        'state_changed',
        (snapshot) => {
          if (snapshot.totalBytes > 0 && onProgress) {
            onProgress(
              Math.min(
                99,
                Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100)
              )
            );
          }
        },
        (err) => reject(err),
        () => {
          onProgress?.(100);
          resolve();
        }
      );
    });

    const imageUrl = await getDownloadURL(task.snapshot.ref);
    return { imageUrl, storagePath: path };
  } catch (error) {
    throw mapStorageError(error, 'upload banner image');
  }
}

export async function uploadFaviconToStorage(
  blob: Blob
): Promise<{ faviconUrl: string; storagePath: string }> {
  const path = `branding/favicon_${Date.now()}.png`;
  const fileRef = storageRef(storage, path);

  try {
    const task = uploadBytesResumable(fileRef, blob, {
      contentType: 'image/png',
      cacheControl: 'public, max-age=31536000',
    });

    await new Promise<void>((resolve, reject) => {
      task.on(
        'state_changed',
        () => {},
        (err) => reject(err),
        () => resolve()
      );
    });

    const faviconUrl = await getDownloadURL(task.snapshot.ref);
    return { faviconUrl, storagePath: path };
  } catch (error) {
    throw mapStorageError(error, 'upload favicon image');
  }
}

export function updateDocumentFavicon(faviconUrl: string): void {
  if (typeof document === 'undefined') return;
  const url = faviconUrl.trim();
  if (!url) return;

  const rels = ['icon', 'shortcut icon', 'apple-touch-icon'];
  rels.forEach((rel) => {
    // Remove existing link elements to force browser to repaint tab icon immediately
    const existing = document.querySelectorAll<HTMLLinkElement>(`link[rel="${rel}"]`);
    existing.forEach((el) => el.remove());

    const link = document.createElement('link');
    link.rel = rel;
    link.type = 'image/png';
    link.href = url;
    document.head.appendChild(link);
  });
}


export async function deleteBannerStorageAsset(
  banner: Pick<HeroSlide, 'storagePath' | 'imageUrl'>
): Promise<void> {
  const target = banner.storagePath?.trim()
    ? banner.storagePath.trim()
    : isFirebaseStorageUrl(banner.imageUrl)
      ? banner.imageUrl.trim()
      : '';

  if (!target) return;

  try {
    await deleteObject(storageRef(storage, target));
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code ?? '')
        : '';
    if (code === 'storage/object-not-found') {
      return;
    }
    throw mapStorageError(error, 'delete banner image');
  }
}

export function subscribeSiteSettings(
  onUpdate: (
    settings: SiteSettings,
    meta: { isRtdbBacked: boolean; bannersEmpty: boolean }
  ) => void,
  onError?: () => void
): () => void {
  const settingsRef = ref(rtdb, 'settings');
  return onValue(
    settingsRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        onUpdate(DEFAULT_SITE_SETTINGS, {
          isRtdbBacked: false,
          bannersEmpty: false,
        });
        return;
      }
      const val = snapshot.val() as Record<string, unknown> | null;
      const bannersEmpty = Boolean(val && val.bannersEmpty === true);
      onUpdate(normalizeSiteSettings(val, DEFAULT_SITE_SETTINGS), {
        isRtdbBacked: true,
        bannersEmpty,
      });
    },
    (error) => {
      console.warn('Realtime settings listener fallback:', error.message);
      onError?.();
    }
  );
}

export function subscribeThemeColor(
  onUpdate: (themeColor: string, meta: { exists: boolean; isError?: boolean }) => void,
  onError?: () => void
): () => void {
  const themeRef = ref(rtdb, 'settings/themeColor');
  return onValue(
    themeRef,
    (snapshot) => {
      const exists = snapshot.exists();
      const resolved = exists
        ? normalizeHexColor(snapshot.val(), DEFAULT_THEME_COLOR)
        : DEFAULT_THEME_COLOR;
      onUpdate(resolved, { exists });
    },
    (error) => {
      console.warn('Realtime themeColor listener fallback:', error.message);
      onUpdate(DEFAULT_THEME_COLOR, { exists: false, isError: true });
      onError?.();
    }
  );
}

export function subscribeGlassEffect(
  onUpdate: (glassEffect: GlassEffectSettings, meta: { exists: boolean; isError?: boolean }) => void,
  onError?: () => void
): () => void {
  const glassRef = ref(rtdb, 'settings/glassEffect');
  return onValue(
    glassRef,
    (snapshot) => {
      const exists = snapshot.exists();
      const resolved = exists
        ? normalizeGlassEffect(snapshot.val(), DEFAULT_GLASS_EFFECT)
        : { ...DEFAULT_GLASS_EFFECT };
      onUpdate(resolved, { exists });
    },
    (error) => {
      console.warn('Realtime glassEffect listener fallback:', error.message);
      onUpdate({ ...DEFAULT_GLASS_EFFECT }, { exists: false, isError: true });
      onError?.();
    }
  );
}

export function subscribeSeoSettings(
  onUpdate: (seo: SeoSettings, meta: { exists: boolean; isError?: boolean }) => void,
  onError?: () => void
): () => void {
  const seoRef = ref(rtdb, 'settings/seo');
  return onValue(
    seoRef,
    (snapshot) => {
      const exists = snapshot.exists();
      const normalized = exists
        ? normalizeSeoSettings(snapshot.val())
        : { ...DEFAULT_SEO_SETTINGS };
      onUpdate(normalized, { exists });
    },
    (error) => {
      console.warn('Realtime SEO listener fallback:', error.message);
      onUpdate({ ...DEFAULT_SEO_SETTINGS }, { exists: false, isError: true });
      onError?.();
    }
  );
}

export function subscribeMaintenanceSettings(
  onUpdate: (
    maintenance: MaintenanceSettings,
    meta: { exists: boolean; isError?: boolean }
  ) => void,
  onError?: () => void
): () => void {
  const maintenanceRef = ref(rtdb, 'settings/maintenance');
  return onValue(
    maintenanceRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        onUpdate(
          { ...DEFAULT_MAINTENANCE_SETTINGS, enabled: false },
          { exists: false }
        );
        return;
      }
      const rawVal = snapshot.val();
      onUpdate(
        normalizeMaintenanceSettings(rawVal, DEFAULT_MAINTENANCE_SETTINGS),
        { exists: true }
      );
    },
    (error) => {
      if ((import.meta as { env?: { DEV?: boolean } }).env?.DEV) {
        console.warn('Realtime maintenance listener fallback:', error.message);
      }
      onUpdate(
        { ...DEFAULT_MAINTENANCE_SETTINGS, enabled: false },
        { exists: false, isError: true }
      );
      onError?.();
    }
  );
}

export function subscribePaymentMethods(
  onUpdate: (methods: PaymentMethodConfig[], meta: { exists: boolean }) => void,
  onError?: (message?: string) => void
): () => void {
  const methodsRef = ref(rtdb, 'settings/paymentGateways');
  return onValue(
    methodsRef,
    (snapshot) => {
      const exists = snapshot.exists();
      const rawVal = exists ? snapshot.val() : null;
      const normalized = normalizePaymentMethodsRtdb(
        rawVal,
        exists,
        DEFAULT_PAYMENT_METHODS
      );
      onUpdate(normalized, { exists });
    },
    (error) => {
      if ((import.meta as { env?: { DEV?: boolean } }).env?.DEV) {
        console.warn('Realtime payment methods listener error:', error.message);
      }
      onError?.(error.message);
    }
  );
}

export function subscribeCategories(
  onUpdate: (categories: StoreCategory[], meta: { exists: boolean; isError?: boolean }) => void,
  onError?: () => void
): () => void {
  const categoriesRef = ref(rtdb, 'settings/categories');
  return onValue(
    categoriesRef,
    (snapshot) => {
      const exists = snapshot.exists();
      const rawVal = exists ? snapshot.val() : null;
      const normalized = normalizeCategoriesRtdb(
        rawVal,
        exists,
        DEFAULT_CATEGORIES
      );
      onUpdate(normalized, { exists });
    },
    (error) => {
      console.warn('Realtime categories listener fallback:', error.message);
      onUpdate(
        normalizeCategoriesRtdb(null, false, DEFAULT_CATEGORIES),
        { exists: false, isError: true }
      );
      onError?.();
    }
  );
}

export function subscribeRealtimeBanners(
  onUpdate: (banners: HeroSlide[], hasBannersNode: boolean) => void,
  onError?: () => void
): () => void {
  const bannersRef = ref(rtdb, 'banners');
  return onValue(
    bannersRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        onUpdate([], false);
        return;
      }
      onUpdate(normalizeRealtimeBanners(snapshot.val()), true);
    },
    (error) => {
      console.warn('Realtime banners listener fallback:', error.message);
      onError?.();
    }
  );
}

export function subscribeRealtimeGames(
  onUpdate: (games: TopupProduct[], isRtdbBacked: boolean) => void,
  onError?: (message?: string) => void
): () => void {
  const gamesRef = ref(rtdb, 'games');
  return onValue(
    gamesRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        onUpdate([], false);
        return;
      }
      onUpdate(normalizeRealtimeGames(snapshot.val()), true);
    },
    (error) => {
      if ((import.meta as { env?: { DEV?: boolean } }).env?.DEV) {
        console.warn('Realtime games listener error:', error.message);
      }
      onError?.(error.message);
    }
  );
}

export async function saveSiteBrandingRtdb(
  siteTitle: string,
  faviconUrl: string,
  logoUrl: string,
  currentSettings: SiteSettings
): Promise<void> {
  const settingsRef = ref(rtdb, 'settings');
  try {
    const snap = await get(settingsRef);
    const cleanTitle = siteTitle.trim().slice(0, 100);
    const cleanFavicon = faviconUrl.trim().slice(0, 2000);
    const cleanLogo = logoUrl.trim().slice(0, 2000);
    if (!snap.exists()) {
      await set(settingsRef, {
        siteTitle: cleanTitle,
        logoUrl: cleanLogo,
        faviconUrl: cleanFavicon,
        bannersEmpty: currentSettings.banners.length === 0,
        updatedAtMs: Date.now(),
      });
    } else {
      await update(settingsRef, {
        siteTitle: cleanTitle,
        logoUrl: cleanLogo,
        faviconUrl: cleanFavicon,
        updatedAtMs: Date.now(),
      });
    }
    clearCachedSiteSettings();
  } catch (error) {
    throw mapRtdbError(error, 'settings');
  }
}

export async function saveNoticeBarRtdb(
  noticeBar: NoticeBarSettings
): Promise<void> {
  const noticeRef = ref(rtdb, 'settings/noticeBar');
  try {
    const payload = {
      isEnabled: Boolean(noticeBar.isEnabled),
      text: (noticeBar.text || '').trim().slice(0, 500),
      updatedAtMs: Date.now(),
    };
    await set(noticeRef, payload);
    clearCachedSiteSettings();
  } catch (error) {
    throw mapRtdbError(error, 'settings/noticeBar');
  }
}

export async function savePopupSettingsRtdb(
  popup: PopupSettings
): Promise<void> {
  const popupRef = ref(rtdb, 'settings/popup');
  try {
    const payload = {
      isEnabled: Boolean(popup.isEnabled),
      title: (popup.title || '').trim().slice(0, 120),
      message: (popup.message || '').trim().slice(0, 1000),
      imageUrl: (popup.imageUrl || '').trim().slice(0, 2000),
      ctaLabel: (popup.ctaLabel || '').trim().slice(0, 50),
      ctaLink: (popup.ctaLink || '').trim().slice(0, 500),
      updatedAtMs: Date.now(),
    };
    await set(popupRef, payload);
    clearCachedSiteSettings();
  } catch (error) {
    throw mapRtdbError(error, 'settings/popup');
  }
}

export async function saveFooterSettingsRtdb(
  footer: FooterSettings
): Promise<void> {
  const footerRef = ref(rtdb, 'settings/footer');
  try {
    const payload = {
      siteDescription: (footer.siteDescription || '').trim().slice(0, 500),
      banglaNote: (footer.banglaNote || '').trim().slice(0, 300),
      popularLinks: footer.popularLinks.slice(0, 12).map((link, idx) => ({
        id: (link.id || `pop-${idx + 1}`).trim().slice(0, 40),
        label: link.label.trim().slice(0, 80),
        target: link.target.trim().slice(0, 500),
      })),
      supportLinks: footer.supportLinks.slice(0, 12).map((link, idx) => ({
        id: (link.id || `sup-${idx + 1}`).trim().slice(0, 40),
        label: link.label.trim().slice(0, 80),
        target: link.target.trim().slice(0, 500),
      })),
      helplineNumber: (footer.helplineNumber || '').trim().slice(0, 60),
      helplineTime: (footer.helplineTime || '').trim().slice(0, 120),
      copyrightText: (footer.copyrightText || '').trim().slice(0, 140),
      updatedAtMs: Date.now(),
    };
    await set(footerRef, payload);
    clearCachedSiteSettings();
  } catch (error) {
    throw mapRtdbError(error, 'settings/footer');
  }
}

export async function saveSupportSettingsRtdb(
  support: SupportSettings
): Promise<void> {
  const supportRef = ref(rtdb, 'settings/support');
  try {
    const cleanCategories = support.ticketCategories
      .map((c) => c.trim().slice(0, 50))
      .filter(Boolean)
      .slice(0, 10);
    const cleanWhatsapp = (support.whatsappNumber || '').trim().slice(0, 30);
    const payload = {
      whatsapp: cleanWhatsapp,
      whatsappNumber: cleanWhatsapp,
      whatsappHours: (support.whatsappHours || '').trim().slice(0, 60),
      telegramUrl: (support.telegramUrl || '').trim().slice(0, 500),
      supportEmail: (support.supportEmail || '').trim().slice(0, 120),
      ticketCategories: cleanCategories,
      ticketsEnabled: Boolean(support.ticketsEnabled),
      updatedAtMs: Date.now(),
    };
    await set(supportRef, payload);
    clearCachedSiteSettings();
  } catch (error) {
    throw mapRtdbError(error, 'settings/support');
  }
}

export async function savePoliciesSettingsRtdb(
  policies: PolicyPagesSettings
): Promise<void> {
  const policiesRef = ref(rtdb, 'settings/policies');
  try {
    const clean = normalizePoliciesSettings(policies, DEFAULT_POLICY_PAGES);
    await set(policiesRef, {
      terms: clean.terms,
      refund: clean.refund,
      privacy: clean.privacy,
      about: clean.about,
    });
    clearCachedSiteSettings();
  } catch (error) {
    throw mapRtdbError(error, 'settings/policies');
  }
}

export async function saveGameDescriptionRtdb(
  gameDescription: GameDescriptionSettings
): Promise<void> {
  const descRef = ref(rtdb, 'settings/gameDescription');
  try {
    const clean = normalizeGameDescriptionSettings(
      gameDescription,
      DEFAULT_GAME_DESCRIPTION
    );
    await set(descRef, {
      content: clean.content,
      warningNote: clean.warningNote ?? '',
      updatedAtMs: Date.now(),
    });
    clearCachedSiteSettings();
  } catch (error) {
    throw mapRtdbError(error, 'settings/gameDescription');
  }
}

export async function saveThemeColorRtdb(themeColor: string): Promise<void> {
  const themeRef = ref(rtdb, 'settings/themeColor');
  try {
    const cleanHex = normalizeHexColor(themeColor, DEFAULT_THEME_COLOR);
    await set(themeRef, cleanHex);
    clearCachedSiteSettings();
  } catch (error) {
    throw mapRtdbError(error, 'settings/themeColor');
  }
}

export async function saveGlassEffectRtdb(
  glassEffect: GlassEffectSettings
): Promise<void> {
  const glassRef = ref(rtdb, 'settings/glassEffect');
  try {
    const clean = normalizeGlassEffect(glassEffect, DEFAULT_GLASS_EFFECT);
    await set(glassRef, {
      enabled: clean.enabled,
      intensity: clean.intensity,
    });
    clearCachedGlassEffect();
    clearCachedSiteSettings();
  } catch (error) {
    throw mapRtdbError(error, 'settings/glassEffect');
  }
}

export async function saveSeoSettingsRtdb(seo: SeoSettings): Promise<void> {
  const seoRef = ref(rtdb, 'settings/seo');
  try {
    const clean = normalizeSeoSettings(seo);
    await set(seoRef, {
      metaTitle: clean.metaTitle,
      metaDescription: clean.metaDescription,
    });
    clearCachedSeoSettings();
    clearCachedSiteSettings();
  } catch (error) {
    throw mapRtdbError(error, 'settings/seo');
  }
}

export async function savePaymentGatewaysRtdb(
  config: AutomatedGatewaySettings
): Promise<void> {
  const gatewaysRef = ref(rtdb, 'settings/automatedGateways');
  try {
    const payload = {
      emonpayEnabled: config.emonpayEnabled === true,
      sslcommerzEnabled: Boolean(config.sslcommerzEnabled),
      sslcommerzSandbox: Boolean(config.sslcommerzSandbox),
      sslcommerzStoreId: (config.sslcommerzStoreId || '').trim().slice(0, 80),
      sslcommerzConfigured: Boolean(config.sslcommerzConfigured),
      bkashApiEnabled: Boolean(config.bkashApiEnabled),
      bkashUsername: (config.bkashUsername || '').trim().slice(0, 80),
      bkashConfigured: Boolean(config.bkashConfigured),
      nagadApiEnabled: Boolean(config.nagadApiEnabled),
      nagadMerchantId: (config.nagadMerchantId || '').trim().slice(0, 80),
      nagadConfigured: Boolean(config.nagadConfigured),
      gatewayNotice: (config.gatewayNotice || '').trim().slice(0, 240),
      updatedAtMs: Date.now(),
    };
    // update() so the sibling `emonpay` (wallet deposit) node is not erased
    await update(gatewaysRef, payload);
    clearCachedSiteSettings();
  } catch (error) {
    throw mapRtdbError(error, 'settings/automatedGateways');
  }
}

const EMONPAY_DEPOSIT_PATH = 'settings/automatedGateways/emonpay';

export function subscribeEmonPayDeposit(
  onUpdate: (config: EmonPayDepositConfig) => void
): () => void {
  return onValue(
    ref(rtdb, EMONPAY_DEPOSIT_PATH),
    (snapshot) => {
      const data = snapshot.val();
      onUpdate(normalizeEmonPayDeposit(data));
    },
    (error) => {
      if ((import.meta as { env?: { DEV?: boolean } }).env?.DEV) {
        console.warn('EmonPay deposit setting unavailable:', error.message);
      }
      onUpdate(EMONPAY_DEPOSIT_DEFAULTS);
    }
  );
}

export async function saveEmonPayDeposit(changes: Partial<EmonPayDepositConfig>): Promise<void> {
  try {
    await update(ref(rtdb, EMONPAY_DEPOSIT_PATH), { ...changes, updatedAtMs: Date.now() });
  } catch (error) {
    throw mapRtdbError(error, EMONPAY_DEPOSIT_PATH);
  }
}

export async function saveGeneralSettingsRtdb(
  general: GeneralSettings
): Promise<void> {
  const generalRef = ref(rtdb, 'settings/general');
  try {
    const cleanBadges: Record<string, 'hot' | 'new' | 'none'> = {};
    Object.entries(general.gameBadges ?? {}).forEach(([gameId, badge]) => {
      const safeKey = gameId.trim().slice(0, 64);
      if (!safeKey) return;
      if (badge === 'hot' || badge === 'new' || badge === 'none') {
        cleanBadges[safeKey] = badge;
      }
    });

    const payload = {
      heroTitle: (general.heroTitle || '').trim().slice(0, 120),
      heroSubtitle: (general.heroSubtitle || '').trim().slice(0, 300),
      heroCtaLabel: (general.heroCtaLabel || '').trim().slice(0, 60),
      checkoutInstructions: (general.checkoutInstructions || '').trim().slice(0, 500),
      orderSuccessMessage: (general.orderSuccessMessage || '').trim().slice(0, 240),
      orderErrorMessage: (general.orderErrorMessage || '').trim().slice(0, 240),
      facebookUrl: (general.facebookUrl || '').trim().slice(0, 500),
      whatsappNumber: (general.whatsappNumber || '').trim().slice(0, 30),
      telegramUrl: (general.telegramUrl || '').trim().slice(0, 500),
      minOrderAmountBdt: Math.max(
        1,
        Math.min(50000, Math.round(Number(general.minOrderAmountBdt) || 1))
      ),
      minWalletDepositBdt: Math.max(
        1,
        Math.min(50000, Math.round(Number(general.minWalletDepositBdt) || 10))
      ),
      showGameBadges: Boolean(general.showGameBadges),
      gameBadges: cleanBadges,
      updatedAtMs: Date.now(),
    };
    await set(generalRef, payload);
    clearCachedSiteSettings();
  } catch (error) {
    throw mapRtdbError(error, 'settings/general');
  }
}

export async function saveMaintenanceSettingsRtdb(
  maintenance: MaintenanceSettings
): Promise<void> {
  const maintenanceRef = ref(rtdb, 'settings/maintenance');
  try {
    const cleanMessage =
      (maintenance.message || '').trim().slice(0, 500) ||
      DEFAULT_MAINTENANCE_SETTINGS.message;
    const cleanEstimatedReturn = (maintenance.estimatedReturn || '')
      .trim()
      .slice(0, 120);
    const payload: Record<string, unknown> = {
      enabled: Boolean(maintenance.enabled),
      message: cleanMessage,
      estimatedReturn: cleanEstimatedReturn,
      updatedAtMs: Date.now(),
    };
    await set(maintenanceRef, payload);
    clearCachedMaintenance();
    clearCachedSiteSettings();
  } catch (error) {
    throw mapRtdbError(error, 'settings/maintenance');
  }
}

export async function saveCategoriesRtdb(
  categories: StoreCategory[]
): Promise<void> {
  const categoriesRef = ref(rtdb, 'settings/categories');
  try {
    const payload = serializeCategoriesForRtdb(categories);
    if (payload.length === 0) {
      await remove(categoriesRef);
    } else {
      await set(categoriesRef, payload);
    }
    clearCachedCategories();
  } catch (error) {
    throw mapRtdbError(error, 'settings/categories');
  }
}

export async function savePaymentMethodsRtdb(
  methods: PaymentMethodConfig[]
): Promise<void> {
  const methodsRef = ref(rtdb, 'settings/paymentGateways');
  try {
    const sorted = [...methods].sort((a, b) => {
      const orderA = Number.isFinite(a.order) ? a.order : 999;
      const orderB = Number.isFinite(b.order) ? b.order : 999;
      if (orderA !== orderB) return orderA - orderB;
      return a.name.localeCompare(b.name);
    });
    const payload = sorted.map((m, idx) => ({
      id: m.id.trim(),
      name: m.name.trim().slice(0, 80),
      type: m.type,
      logoUrl: m.logoUrl.trim().slice(0, 500),
      number: m.number.trim().slice(0, 60),
      accountName: m.accountName.trim().slice(0, 100),
      instructions: m.instructions.trim().slice(0, 500),
      shortDescription: m.shortDescription.trim().slice(0, 200),
      active: m.active !== false,
      order: Number.isFinite(m.order) ? Math.round(m.order) : idx + 1,
    }));
    await set(methodsRef, payload);
  } catch (error) {
    throw mapRtdbError(error, 'settings/paymentGateways');
  }
}

export async function saveBannersRtdb(
  banners: HeroSlide[],
  currentSettings?: SiteSettings
): Promise<void> {
  const bannersRef = ref(rtdb, 'banners');
  try {
    if (banners.length === 0) {
      await remove(bannersRef);
    } else {
      const payload: Record<string, Record<string, unknown>> = {};
      banners.forEach((slide, idx) => {
        payload[slide.id] = serializeBannerForRtdb(slide, idx);
      });
      await set(bannersRef, payload);
    }

    const settingsRef = ref(rtdb, 'settings');
    const settingsSnap = await get(settingsRef).catch(() => null);
    if (!settingsSnap || !settingsSnap.exists()) {
      await set(settingsRef, {
        siteTitle: currentSettings?.siteTitle || DEFAULT_SITE_TITLE,
        logoUrl: currentSettings?.logoUrl || '',
        faviconUrl: currentSettings?.faviconUrl || '',
        bannersEmpty: banners.length === 0,
        updatedAtMs: Date.now(),
      });
    } else {
      await update(settingsRef, {
        bannersEmpty: banners.length === 0,
        updatedAtMs: Date.now(),
      });
    }
    clearCachedBanners();
    clearCachedSiteSettings();
  } catch (error) {
    throw mapRtdbError(error, 'banners');
  }
}

export async function deleteBannerFromDbAndStorage(
  banner: HeroSlide,
  remainingBanners: HeroSlide[],
  currentSettings: SiteSettings
): Promise<void> {
  await deleteBannerStorageAsset(banner);
  await saveBannersRtdb(remainingBanners, currentSettings);
}

export async function ensureRtdbGamesSeeded(
  allProducts: TopupProduct[],
  alreadyRtdbBacked: boolean
): Promise<void> {
  if (alreadyRtdbBacked) return;
  const gamesRef = ref(rtdb, 'games');
  try {
    const snap = await get(gamesRef);
    if (snap.exists()) return;
    const payload: Record<string, Record<string, unknown>> = {};
    allProducts.forEach((prod, index) => {
      payload[prod.id] = serializeGameForRtdb(prod, prod.sortOrder ?? index);
    });
    await set(gamesRef, payload);
  } catch (error) {
    throw mapRtdbError(error, 'games');
  }
}

export async function saveGameRtdb(
  product: TopupProduct,
  allProducts: TopupProduct[],
  alreadyRtdbBacked: boolean
): Promise<void> {
  await ensureRtdbGamesSeeded(allProducts, alreadyRtdbBacked);
  const existingIdx = allProducts.findIndex((p) => p.id === product.id);
  const sortOrder =
    typeof product.sortOrder === 'number'
      ? product.sortOrder
      : existingIdx >= 0
        ? existingIdx
        : allProducts.length;
  try {
    await set(
      ref(rtdb, `games/${product.id}`),
      serializeGameForRtdb(product, sortOrder)
    );
    clearCachedCatalog();
  } catch (error) {
    throw mapRtdbError(error, `games/${product.id}`);
  }
}

export async function saveGamePackagesRtdb(
  productId: string,
  packages: TopupPackage[],
  allProducts: TopupProduct[],
  alreadyRtdbBacked: boolean
): Promise<void> {
  await ensureRtdbGamesSeeded(allProducts, alreadyRtdbBacked);
  try {
    await set(
      ref(rtdb, `games/${productId}/packages`),
      serializePackagesForRtdb(packages)
    );
    clearCachedCatalog();
  } catch (error) {
    throw mapRtdbError(error, `games/${productId}/packages`);
  }
}

export async function deleteGameRtdb(
  productId: string,
  allProducts: TopupProduct[],
  alreadyRtdbBacked: boolean
): Promise<void> {
  await ensureRtdbGamesSeeded(allProducts, alreadyRtdbBacked);
  try {
    await remove(ref(rtdb, `games/${productId}`));
    clearCachedCatalog();
  } catch (error) {
    throw mapRtdbError(error, `games/${productId}`);
  }
}

export function subscribeDepositMethods(
  onUpdate: (methods: DepositMethodConfig[], meta: { exists: boolean }) => void,
  onError?: (message?: string) => void
): () => void {
  const methodsRef = ref(rtdb, 'settings/depositMethods');
  return onValue(
    methodsRef,
    (snapshot) => {
      const exists = snapshot.exists();
      const rawVal = exists ? snapshot.val() : null;
      const normalized = normalizeDepositMethodsRtdb(
        rawVal,
        exists,
        DEFAULT_DEPOSIT_METHODS
      );
      onUpdate(normalized, { exists });
    },
    (error) => {
      if ((import.meta as { env?: { DEV?: boolean } }).env?.DEV) {
        console.warn('Realtime deposit methods listener error:', error.message);
      }
      onError?.(error.message);
    }
  );
}

export async function saveDepositMethodsRtdb(
  methods: DepositMethodConfig[]
): Promise<void> {
  const methodsRef = ref(rtdb, 'settings/depositMethods');
  try {
    const sorted = [...methods].sort((a, b) => {
      const orderA = Number.isFinite(a.order) ? a.order : 999;
      const orderB = Number.isFinite(b.order) ? b.order : 999;
      if (orderA !== orderB) return orderA - orderB;
      return a.name.localeCompare(b.name);
    });
    const payload = sorted.map((m, idx) => ({
      id: m.id.trim(),
      name: m.name.trim().slice(0, 80),
      type: m.type.trim().slice(0, 40),
      logoUrl: m.logoUrl.trim().slice(0, 500),
      number: m.number.trim().slice(0, 60),
      accountName: m.accountName.trim().slice(0, 100),
      instructions: m.instructions.trim().slice(0, 500),
      shortDescription: m.shortDescription.trim().slice(0, 200),
      minAmount: Number.isFinite(m.minAmount) ? Math.max(1, m.minAmount) : 100,
      maxAmount: Number.isFinite(m.maxAmount) ? Math.max(1, m.maxAmount) : 25000,
      active: m.active !== false,
      order: Number.isFinite(m.order) ? Math.round(m.order) : idx + 1,
    }));
    await set(methodsRef, payload);
  } catch (error) {
    throw mapRtdbError(error, 'settings/depositMethods');
  }
}
