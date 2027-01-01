import type {
  GlassEffectSettings,
  HeroSlide,
  MaintenanceSettings,
  SeoSettings,
  SiteSettings,
  StoreCategory,
  TopupProduct,
} from '../types/store';

export const STOREFRONT_CACHE_KEYS = {
  catalog: 'jolditopup_swr_catalog_v1',
  settings: 'jolditopup_swr_settings_v1',
  banners: 'jolditopup_swr_banners_v1',
  categories: 'jolditopup_swr_categories_v1',
  maintenance: 'jolditopup_swr_maintenance_v1',
  glassEffect: 'jolditopup_swr_glass_v1',
  seo: 'jolditopup_swr_seo_v1',
} as const;

export const STOREFRONT_CACHE_VERSION = 1;
export const THEME_COLOR_STORAGE_KEY = 'jolditopup_theme_color_cache';

export interface CachedEnvelope<T> {
  v: number;
  updatedAtMs: number;
  data: T;
}

export interface CachedCatalogPayload {
  products: TopupProduct[];
  isRtdbBacked: boolean;
}

export interface CachedBannersPayload {
  banners: HeroSlide[];
  hasBannersNode: boolean;
}

export interface CachedCategoriesPayload {
  categories: StoreCategory[];
  isDbBacked: boolean;
}

function getSafeLocalStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access errors in restricted contexts
  }
  return null;
}

function readCacheEnvelope<T>(key: string): CachedEnvelope<T> | null {
  const storage = getSafeLocalStorage();
  if (!storage) return null;

  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedEnvelope<T>> | null;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      parsed.v !== STOREFRONT_CACHE_VERSION ||
      typeof parsed.updatedAtMs !== 'number' ||
      !Number.isFinite(parsed.updatedAtMs) ||
      parsed.data === undefined
    ) {
      return null;
    }
    return parsed as CachedEnvelope<T>;
  } catch {
    return null;
  }
}

function writeCacheEnvelope<T>(key: string, data: T): void {
  const storage = getSafeLocalStorage();
  if (!storage) return;

  try {
    const payload: CachedEnvelope<T> = {
      v: STOREFRONT_CACHE_VERSION,
      updatedAtMs: Date.now(),
      data,
    };
    storage.setItem(key, JSON.stringify(payload));
  } catch {
    // Ignore quota or serialization errors so live UI never breaks
  }
}

function removeCacheKey(key: string): void {
  const storage = getSafeLocalStorage();
  if (!storage) return;

  try {
    storage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

export function getCachedCatalog(): (CachedCatalogPayload & { updatedAtMs: number }) | null {
  const env = readCacheEnvelope<CachedCatalogPayload>(STOREFRONT_CACHE_KEYS.catalog);
  if (!env || !env.data || !Array.isArray(env.data.products)) return null;
  if (!env.data.isRtdbBacked && env.data.products.length === 0) return null;
  return {
    products: env.data.products,
    isRtdbBacked: Boolean(env.data.isRtdbBacked),
    updatedAtMs: env.updatedAtMs,
  };
}

export function saveCachedCatalog(products: TopupProduct[], isRtdbBacked: boolean): void {
  if (!isRtdbBacked && products.length === 0) {
    removeCacheKey(STOREFRONT_CACHE_KEYS.catalog);
    return;
  }
  writeCacheEnvelope<CachedCatalogPayload>(STOREFRONT_CACHE_KEYS.catalog, {
    products,
    isRtdbBacked,
  });
}

export function clearCachedCatalog(): void {
  removeCacheKey(STOREFRONT_CACHE_KEYS.catalog);
}

export function getCachedBanners(): (CachedBannersPayload & { updatedAtMs: number }) | null {
  const env = readCacheEnvelope<CachedBannersPayload>(STOREFRONT_CACHE_KEYS.banners);
  if (!env || !env.data || !Array.isArray(env.data.banners)) return null;
  return {
    banners: env.data.banners,
    hasBannersNode: Boolean(env.data.hasBannersNode),
    updatedAtMs: env.updatedAtMs,
  };
}

export function saveCachedBanners(banners: HeroSlide[], hasBannersNode: boolean): void {
  writeCacheEnvelope<CachedBannersPayload>(STOREFRONT_CACHE_KEYS.banners, {
    banners,
    hasBannersNode,
  });
}

export function clearCachedBanners(): void {
  removeCacheKey(STOREFRONT_CACHE_KEYS.banners);
}

export function getCachedSiteSettings(): { settings: SiteSettings; updatedAtMs: number } | null {
  const env = readCacheEnvelope<SiteSettings>(STOREFRONT_CACHE_KEYS.settings);
  if (!env || !env.data || typeof env.data !== 'object') return null;
  if (typeof env.data.siteTitle !== 'string' || !Array.isArray(env.data.banners)) {
    return null;
  }
  return {
    settings: env.data,
    updatedAtMs: env.updatedAtMs,
  };
}

export function saveCachedSiteSettings(settings: SiteSettings): void {
  writeCacheEnvelope<SiteSettings>(STOREFRONT_CACHE_KEYS.settings, settings);
}

export function clearCachedSiteSettings(): void {
  removeCacheKey(STOREFRONT_CACHE_KEYS.settings);
}

export function getCachedCategories(): (CachedCategoriesPayload & { updatedAtMs: number }) | null {
  const env = readCacheEnvelope<CachedCategoriesPayload>(STOREFRONT_CACHE_KEYS.categories);
  if (!env || !env.data || !Array.isArray(env.data.categories)) return null;
  return {
    categories: env.data.categories,
    isDbBacked: Boolean(env.data.isDbBacked),
    updatedAtMs: env.updatedAtMs,
  };
}

export function saveCachedCategories(categories: StoreCategory[], isDbBacked: boolean): void {
  writeCacheEnvelope<CachedCategoriesPayload>(STOREFRONT_CACHE_KEYS.categories, {
    categories,
    isDbBacked,
  });
}

export function clearCachedCategories(): void {
  removeCacheKey(STOREFRONT_CACHE_KEYS.categories);
}

export function getCachedMaintenance(): { maintenance: MaintenanceSettings; updatedAtMs: number } | null {
  const env = readCacheEnvelope<MaintenanceSettings>(STOREFRONT_CACHE_KEYS.maintenance);
  if (!env || !env.data || typeof env.data !== 'object') return null;
  if (typeof env.data.enabled !== 'boolean') return null;
  return {
    maintenance: env.data,
    updatedAtMs: env.updatedAtMs,
  };
}

export function saveCachedMaintenance(maintenance: MaintenanceSettings): void {
  writeCacheEnvelope<MaintenanceSettings>(STOREFRONT_CACHE_KEYS.maintenance, maintenance);
}

export function clearCachedMaintenance(): void {
  removeCacheKey(STOREFRONT_CACHE_KEYS.maintenance);
}

export function getCachedGlassEffect(): GlassEffectSettings | null {
  const env = readCacheEnvelope<GlassEffectSettings>(STOREFRONT_CACHE_KEYS.glassEffect);
  if (!env || !env.data || typeof env.data !== 'object') return null;
  if (typeof env.data.enabled !== 'boolean') return null;
  return env.data;
}

export function saveCachedGlassEffect(glassEffect: GlassEffectSettings): void {
  writeCacheEnvelope<GlassEffectSettings>(STOREFRONT_CACHE_KEYS.glassEffect, glassEffect);
}

export function clearCachedGlassEffect(): void {
  removeCacheKey(STOREFRONT_CACHE_KEYS.glassEffect);
}

export function getCachedSeoSettings(): SeoSettings | null {
  const env = readCacheEnvelope<SeoSettings>(STOREFRONT_CACHE_KEYS.seo);
  if (!env || !env.data || typeof env.data !== 'object') return null;
  if (typeof env.data.metaTitle !== 'string' && typeof env.data.metaDescription !== 'string') {
    return null;
  }
  return env.data;
}

export function saveCachedSeoSettings(seo: SeoSettings): void {
  writeCacheEnvelope<SeoSettings>(STOREFRONT_CACHE_KEYS.seo, seo);
}

export function clearCachedSeoSettings(): void {
  removeCacheKey(STOREFRONT_CACHE_KEYS.seo);
}

export function clearAllStorefrontCaches(): void {
  Object.values(STOREFRONT_CACHE_KEYS).forEach(removeCacheKey);
  removeCacheKey(THEME_COLOR_STORAGE_KEY);
}
