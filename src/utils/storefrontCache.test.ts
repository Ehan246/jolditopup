import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearAllStorefrontCaches,
  clearCachedBanners,
  clearCachedCatalog,
  clearCachedCategories,
  clearCachedSiteSettings,
  getCachedBanners,
  getCachedCatalog,
  getCachedCategories,
  getCachedGlassEffect,
  getCachedMaintenance,
  getCachedSeoSettings,
  getCachedSiteSettings,
  saveCachedBanners,
  saveCachedCatalog,
  saveCachedCategories,
  saveCachedGlassEffect,
  saveCachedMaintenance,
  saveCachedSeoSettings,
  saveCachedSiteSettings,
  STOREFRONT_CACHE_KEYS,
  THEME_COLOR_STORAGE_KEY,
} from './storefrontCache';
import { DEFAULT_SITE_SETTINGS } from '../services/realtimeCmsService';
import type { HeroSlide, StoreCategory, TopupProduct } from '../types/store';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

function withMockWindowStorage(fn: (storage: Storage) => void) {
  const prevWindow = (globalThis as { window?: unknown }).window;
  const storage = createMemoryStorage();
  (globalThis as { window?: unknown }).window = { localStorage: storage };
  try {
    fn(storage);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
}

test('storefrontCache saves and hydrates catalog, banners, settings, categories, maintenance, glass, and SEO cleanly', () => {
  withMockWindowStorage((storage) => {
    assert.equal(getCachedCatalog(), null);
    assert.equal(getCachedBanners(), null);
    assert.equal(getCachedSiteSettings(), null);
    assert.equal(getCachedCategories(), null);
    assert.equal(getCachedMaintenance(), null);
    assert.equal(getCachedGlassEffect(), null);
    assert.equal(getCachedSeoSettings(), null);

    const sampleProducts: TopupProduct[] = [
      {
        id: 'pubg-mobile-uc',
        slug: 'pubg-mobile-uc',
        title: 'PUBG Mobile UC',
        subtitle: 'Instant Delivery',
        category: 'games',
        categoryLabel: 'PUBG Mobile',
        deliverySpeed: 'Instant',
        inputKind: 'uid',
        inputLabel: 'Player ID',
        inputPlaceholder: 'Enter Player ID',
        accentFrom: '#0f172a',
        accentTo: '#1e293b',
        iconKey: 'uc',
        instructions: [],
        imageUrl: 'https://example.com/pubg.png',
        packages: [{ id: 'p1', label: '60 UC', priceBdt: 118, inStock: true }],
      },
    ];
    saveCachedCatalog(sampleProducts, true);
    const cachedCatalog = getCachedCatalog();
    assert.ok(cachedCatalog);
    assert.equal(cachedCatalog.isRtdbBacked, true);
    assert.equal(cachedCatalog.products.length, 1);
    assert.equal(cachedCatalog.products[0].id, 'pubg-mobile-uc');

    const sampleBanners: HeroSlide[] = [
      {
        id: 'b1',
        imageUrl: 'https://example.com/b1.png',
        redirectLink: 'pubg-mobile-uc',
      },
    ];
    saveCachedBanners(sampleBanners, true);
    const cachedBanners = getCachedBanners();
    assert.ok(cachedBanners);
    assert.equal(cachedBanners.hasBannersNode, true);
    assert.equal(cachedBanners.banners[0].id, 'b1');

    saveCachedSiteSettings({
      ...DEFAULT_SITE_SETTINGS,
      siteTitle: 'JoldiTopUp Cached',
      banners: sampleBanners,
    });
    const cachedSettings = getCachedSiteSettings();
    assert.ok(cachedSettings);
    assert.equal(cachedSettings.settings.siteTitle, 'JoldiTopUp Cached');
    assert.equal(cachedSettings.settings.banners[0].id, 'b1');

    const sampleCategories: StoreCategory[] = [
      {
        id: 'cat-1',
        name: 'Mobile Games',
        slug: 'mobile-games',
        sectionTitle: 'Mobile Games',
        order: 1,
        isActive: true,
      },
    ];
    saveCachedCategories(sampleCategories, true);
    const cachedCategories = getCachedCategories();
    assert.ok(cachedCategories);
    assert.equal(cachedCategories.isDbBacked, true);
    assert.equal(cachedCategories.categories[0].slug, 'mobile-games');

    saveCachedMaintenance({
      enabled: false,
      message: 'Scheduled maintenance',
      estimatedReturn: '10 mins',
    });
    assert.equal(getCachedMaintenance()?.maintenance.enabled, false);

    saveCachedGlassEffect({ enabled: true, intensity: 'medium' });
    assert.deepEqual(getCachedGlassEffect(), { enabled: true, intensity: 'medium' });

    saveCachedSeoSettings({ metaTitle: 'Custom Title', metaDescription: 'Custom Desc' });
    assert.deepEqual(getCachedSeoSettings(), {
      metaTitle: 'Custom Title',
      metaDescription: 'Custom Desc',
    });

    // Updating removes stale state cleanly
    clearCachedCatalog();
    assert.equal(getCachedCatalog(), null);
    clearCachedBanners();
    assert.equal(getCachedBanners(), null);
    clearCachedSiteSettings();
    assert.equal(getCachedSiteSettings(), null);
    clearCachedCategories();
    assert.equal(getCachedCategories(), null);

    // Full clear removes everything including theme color cache
    storage.setItem(THEME_COLOR_STORAGE_KEY, '#2563eb');
    saveCachedCatalog(sampleProducts, true);
    clearAllStorefrontCaches();
    assert.equal(storage.getItem(THEME_COLOR_STORAGE_KEY), null);
    assert.equal(storage.getItem(STOREFRONT_CACHE_KEYS.catalog), null);
  });
});

test('storefrontCache ignores empty non-RTDB catalog and recovers safely from corrupted JSON or storage failures', () => {
  withMockWindowStorage((storage) => {
    // Empty non-RTDB catalog should not cache
    saveCachedCatalog([], false);
    assert.equal(getCachedCatalog(), null);

    // Empty RTDB-backed catalog IS persisted as intentional empty state
    saveCachedCatalog([], true);
    assert.deepEqual(getCachedCatalog()?.products, []);

    // Corrupted JSON or wrong schema version returns null instead of throwing
    storage.setItem(STOREFRONT_CACHE_KEYS.catalog, '{bad-json');
    assert.equal(getCachedCatalog(), null);

    storage.setItem(
      STOREFRONT_CACHE_KEYS.settings,
      JSON.stringify({ v: 999, updatedAtMs: Date.now(), data: { siteTitle: 'Old' } })
    );
    assert.equal(getCachedSiteSettings(), null);

    // QuotaExceededError on setItem does not throw
    const throwingStorage: Storage = {
      ...storage,
      setItem() {
        throw new Error('QuotaExceededError');
      },
      getItem(k: string) {
        return storage.getItem(k);
      },
      removeItem(k: string) {
        storage.removeItem(k);
      },
      clear() {
        storage.clear();
      },
      key(i: number) {
        return storage.key(i);
      },
      get length() {
        return storage.length;
      },
    };
    (globalThis as { window?: unknown }).window = { localStorage: throwingStorage };
    assert.doesNotThrow(() =>
      saveCachedMaintenance({ enabled: false, message: 'ok', estimatedReturn: '' })
    );
  });
});
