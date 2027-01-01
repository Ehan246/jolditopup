import { isPublicFeedItem } from './utils/feedVisibility';
import { logError } from './utils/logError';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Gamepad2,
  Layers,
  Lock,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { AdminLoginView, AdminPanel } from './components/admin/lazyAdmin';
import { AuthModal } from './components/AuthModal';
import { CartView } from './components/CartView';
import { CheckoutView } from './components/CheckoutView';
import { Footer } from './components/Footer';
import { HeroCarousel } from './components/HeroCarousel';
import { HomepagePopup } from './components/HomepagePopup';
import { LatestOrdersFeed } from './components/LatestOrdersFeed';
import { MaintenanceView } from './components/MaintenanceView';
import { Navbar, type AppView } from './components/Navbar';
import { OrderSuccessView } from './components/OrderSuccessView';
import { PaymentSuccessView } from './components/PaymentSuccessView';
import { ParticleBackground } from './components/ParticleBackground';
import { PolicyPageView } from './components/PolicyPageView';
import { ProductArtwork } from './components/ProductArtwork';
import { ProductOrderView } from './components/ProductOrderView';
import {
  SkeletonCard,
  SkeletonCategoryBar,
  StorefrontLoadingSkeleton,
} from './components/Skeletons';
import { UserDashboard, type DashboardTab } from './components/UserDashboard';
import { WhatsAppFloatingButton } from './components/WhatsAppFloatingButton';
import { useAuth } from './contexts/AuthContext';
import { useSeo } from './hooks/useSeo';
import {
  ALL_SERVICES_CATEGORY,
  DEFAULT_CATEGORIES,
} from './data/catalog';
import {
  DEFAULT_SITE_SETTINGS,
  subscribeCategories,
  subscribeDepositMethods,
  saveDepositMethodsRtdb,
  subscribeGlassEffect,
  subscribeMaintenanceSettings,
  subscribePaymentMethods,
  subscribeRealtimeBanners,
  subscribeRealtimeGames,
  subscribeSiteSettings,
  subscribeThemeColor,
  updateDocumentFavicon,
} from './services/realtimeCmsService';
import {
  clearUserCart,
  ensureUserProfile,
  fetchUserCart,
  fetchUserDeposits,
  fetchUserOrders,
  fetchUserRefundRequests,
  fetchUserTickets,
  getEmptyUserProfile,
  saveUserCart,
  subscribePublicFeed,
} from './services/storeService';
import {
  fetchUserCouponUsages,
  subscribeCoupons,
} from './services/couponService';
import type {
  CartItem,
  CartState,
  CategoryId,
  CouponRecord,
  CouponUsageRecord,
  DepositMethodConfig,
  DepositRecord,
  FeedItem,
  GlassEffectSettings,
  MaintenanceSettings,
  MfsChannel,
  OrderRecord,
  PaymentMethodConfig,
  RefundRequest,
  SiteSettings,
  StoreCategory,
  SupportTicket,
  TopupProduct,
  UserProfile,
} from './types/store';
import {
  applyGlassEffectToDocument,
  applyThemeColorToDocument,
  buildRouteUrlForView,
  DEFAULT_GENERAL_SETTINGS,
  DEFAULT_GLASS_EFFECT,
  DEFAULT_MAINTENANCE_SETTINGS,
  DEFAULT_THEME_COLOR,
  getCachedThemeColor,
  getMinProductPrice,
  getVisibleCategoriesForStorefront,
  getVisibleStorefrontProducts,
  isAdminRouteView,
  isPolicyRouteView,
  POLICY_PAGE_META,
  resolveGameBadge,
  resolveMaintenanceGateState,
  resolveRouteStateFromUrl,
  type ResolvedRouteState,
} from './utils/adminLogic';
import {
  addItemToCartState,
  calculateCartTotals,
  clearCartFromStorage,
  createEmptyCartState,
  loadCartFromStorage,
  getCartOwner,
  setCartOwner,
  shouldDiscardCart,
  mergeCartStates,
  normalizeCouponCode,
  removeCartItemById,
  saveCartToStorage,
  updateCartItemQty,
} from './utils/cartLogic';
import type {
  BillingDetails,
  CheckoutStepNumber,
} from './utils/checkoutLogic';
import { getDefaultUidForProduct } from './utils/dashboardLogic';
import {
  doesProductMatchCategory,
  filterProducts,
  formatBdt,
  selectLatestFeedItems,
} from './utils/orderLogic';
import {
  getCachedBanners,
  getCachedCatalog,
  getCachedCategories,
  getCachedGlassEffect,
  getCachedMaintenance,
  getCachedSiteSettings,
  saveCachedBanners,
  saveCachedCatalog,
  saveCachedCategories,
  saveCachedGlassEffect,
  saveCachedMaintenance,
  saveCachedSiteSettings,
} from './utils/storefrontCache';

const FIREBASE_LOAD_TIMEOUT_MS = 6000;

function isDashboardView(view: AppView): view is DashboardTab {
  return (
    view === 'profile' ||
    view === 'orders' ||
    view === 'wallet' ||
    view === 'support'
  );
}

const LAST_ORDER_IDS_STORAGE_KEY = 'jolditopup_last_order_ids';

function getInitialRouteStateFromUrl(): ResolvedRouteState {
  try {
    return resolveRouteStateFromUrl(
      window.location.pathname,
      window.location.hash,
      window.location.search
    );
  } catch {
    return { view: 'home' };
  }
}

export default function App() {
  const initialRouteRef = useRef<ResolvedRouteState | null>(null);
  if (initialRouteRef.current === null) {
    initialRouteRef.current = getInitialRouteStateFromUrl();
  }
  const [activeView, setActiveView] = useState<AppView>(
    () => initialRouteRef.current!.view
  );
  const [selectedProductId, setSelectedProductId] = useState<string>(
    () => initialRouteRef.current!.productId || ''
  );
  const [routeOrderId, setRouteOrderId] = useState<string | null>(
    () => initialRouteRef.current!.orderId ?? null
  );
  const [selectedCategory, setSelectedCategory] = useState<CategoryId>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const initialCacheRef = useRef<{
    settings: ReturnType<typeof getCachedSiteSettings>;
    banners: ReturnType<typeof getCachedBanners>;
    catalog: ReturnType<typeof getCachedCatalog>;
    categories: ReturnType<typeof getCachedCategories>;
    maintenance: ReturnType<typeof getCachedMaintenance>;
    glassEffect: ReturnType<typeof getCachedGlassEffect>;
  } | null>(null);
  if (initialCacheRef.current === null) {
    initialCacheRef.current = {
      settings: getCachedSiteSettings(),
      banners: getCachedBanners(),
      catalog: getCachedCatalog(),
      categories: getCachedCategories(),
      maintenance: getCachedMaintenance(),
      glassEffect: getCachedGlassEffect(),
    };
  }
  const initialCache = initialCacheRef.current;

  const [siteSettings, setSiteSettings] = useState<SiteSettings>(() => {
    const base = initialCache.settings?.settings ?? DEFAULT_SITE_SETTINGS;
    return initialCache.banners
      ? { ...base, banners: initialCache.banners.banners }
      : base;
  });
  const [liveThemeColor, setLiveThemeColor] = useState<string>(() =>
    getCachedThemeColor()
  );
  const [liveGlassEffect, setLiveGlassEffect] = useState<GlassEffectSettings>(
    () => initialCache.glassEffect ?? DEFAULT_GLASS_EFFECT
  );
  const [maintenanceSettings, setMaintenanceSettings] =
    useState<MaintenanceSettings>(
      () => initialCache.maintenance?.maintenance ?? DEFAULT_MAINTENANCE_SETTINGS
    );
  const [maintenanceLoading, setMaintenanceLoading] = useState<boolean>(
    () => initialCache.maintenance === null
  );
  const [storefrontError, setStorefrontError] = useState<string | null>(null);
  const [settingsRetryKey, setSettingsRetryKey] = useState<number>(0);
  const [catalogProducts, setCatalogProducts] = useState<TopupProduct[]>(
    () => initialCache.catalog?.products ?? []
  );
  const [isCatalogCloudBacked, setIsCatalogCloudBacked] = useState<boolean>(
    () => initialCache.catalog?.isRtdbBacked ?? false
  );
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogRetryKey, setCatalogRetryKey] = useState<number>(0);
  const catalogProductsRef = useRef<TopupProduct[]>(catalogProducts);
  catalogProductsRef.current = catalogProducts;
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodConfig[]>([]);
  const [paymentMethodsLoading, setPaymentMethodsLoading] = useState<boolean>(true);
  const [paymentMethodsError, setPaymentMethodsError] = useState<string | null>(null);
  const [paymentMethodsRetryKey, setPaymentMethodsRetryKey] = useState<number>(0);
  const [depositMethods, setDepositMethods] = useState<DepositMethodConfig[]>([]);
  const [depositMethodsLoading, setDepositMethodsLoading] = useState<boolean>(true);
  const [depositMethodsError, setDepositMethodsError] = useState<string | null>(null);
  const [depositMethodsRetryKey, setDepositMethodsRetryKey] = useState<number>(0);
  const [coupons, setCoupons] = useState<CouponRecord[]>([]);
  const [couponsLoading, setCouponsLoading] = useState<boolean>(true);
  const [userCouponUsages, setUserCouponUsages] = useState<CouponUsageRecord[]>([]);
  const mfsChannels = useMemo<MfsChannel[]>(() => {
    return depositMethods.map((m) => ({
      id: m.id as any,
      name: m.name,
      accountType: m.accountName || m.type,
      merchantNumber: m.number,
      colorClass: 'bg-[var(--primary-color)] text-[var(--primary-on)]',
      badgeText: m.shortDescription || m.type,
      isActive: m.active,
    }));
  }, [depositMethods]);

  const handleSaveDepositMethods = async (nextMethods: DepositMethodConfig[]) => {
    await saveDepositMethodsRtdb(nextMethods);
    setDepositMethods(nextMethods);
  };

  const {
    user,
    authLoading,
    isAdmin,
    adminCheckLoading,
    verifyAdminAccess,
    signOutUser,
  } = useAuth();
  const [adminVerifying, setAdminVerifying] = useState<boolean>(false);
  const [adminLoginDeniedEmail, setAdminLoginDeniedEmail] = useState<string | null>(
    null
  );
  const [userProfile, setUserProfile] = useState<UserProfile>(() =>
    getEmptyUserProfile()
  );
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [walletBalance, setWalletBalance] = useState<number>(0);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [deposits, setDeposits] = useState<DepositRecord[]>([]);
  const [refundRequests, setRefundRequests] = useState<RefundRequest[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [ordersLoading, setOrdersLoading] = useState<boolean>(false);
  const [ordersHydratedUid, setOrdersHydratedUid] = useState<string | null>(null);
  const [ticketsLoading, setTicketsLoading] = useState<boolean>(false);
  const [catalogLoading, setCatalogLoading] = useState<boolean>(
    () => initialCache.catalog === null
  );
  const [categories, setCategories] = useState<StoreCategory[]>(
    () => initialCache.categories?.categories ?? DEFAULT_CATEGORIES
  );
  const [isCategoriesDbBacked, setIsCategoriesDbBacked] = useState<boolean>(
    () => initialCache.categories?.isDbBacked ?? false
  );
  const [categoriesLoading, setCategoriesLoading] = useState<boolean>(
    () => initialCache.categories === null
  );
  const [bannersLoading, setBannersLoading] = useState<boolean>(
    () => initialCache.banners === null && initialCache.settings === null
  );
  const [feedLoading, setFeedLoading] = useState<boolean>(true);
  const [feedItems, setFeedItems] = useState<FeedItem[]>([]);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [feedRetryKey, setFeedRetryKey] = useState<number>(0);
  const [cartState, setCartState] = useState<CartState>(() =>
    loadCartFromStorage()
  );
  const [checkoutInitialStep, setCheckoutInitialStep] =
    useState<CheckoutStepNumber>(1);
  const [checkoutBilling, setCheckoutBilling] =
    useState<BillingDetails | null>(() => {
      try {
        const raw = window.sessionStorage.getItem('jolditopup_checkout_billing');
        if (!raw) return null;
        return JSON.parse(raw) as BillingDetails;
      } catch {
        return null;
      }
    });
  const [confirmedCheckout, setConfirmedCheckout] = useState<{
    orders: OrderRecord[];
    billing?: BillingDetails | null;
  } | null>(null);
  const cartStateRef = useRef<CartState>(cartState);
  cartStateRef.current = cartState;
  const cartOwnerRef = useRef<string | null>(getCartOwner());
  const [storeToast, setStoreToast] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showStoreToast = (type: 'success' | 'error', message: string) => {
    setStoreToast({ type, message });
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setStoreToast(null);
      toastTimerRef.current = null;
    }, 4500);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const syncRouteFromLocation = () => {
      const next = resolveRouteStateFromUrl(
        window.location.pathname,
        window.location.hash,
        window.location.search
      );
      if (isAdminRouteView(next.view)) {
        setAdminLoginDeniedEmail(null);
      } else {
        setAdminVerifying(false);
      }
      if (next.productId) {
        setSelectedProductId(next.productId);
      }
      setRouteOrderId(next.orderId ?? null);
      if (next.view === 'order-success' && next.orderId) {
        setConfirmedCheckout((prev) => {
          if (!prev) return prev;
          const stillMatches = prev.orders.some(
            (ord) => ord.id === next.orderId || ord.orderNumber === next.orderId
          );
          return stillMatches ? prev : null;
        });
      }
      setActiveView(next.view);
    };
    window.addEventListener('hashchange', syncRouteFromLocation);
    window.addEventListener('popstate', syncRouteFromLocation);
    return () => {
      window.removeEventListener('hashchange', syncRouteFromLocation);
      window.removeEventListener('popstate', syncRouteFromLocation);
    };
  }, []);

  useEffect(() => {
    let settingsSettled = false;
    let bannersSettled = false;
    let categoriesSettled = false;
    let maintenanceSettled = false;

    const markAllCoreSettled = () => {
      if (
        settingsSettled &&
        bannersSettled &&
        categoriesSettled &&
        maintenanceSettled
      ) {
        window.clearTimeout(safetyTimer);
        setStorefrontError(null);
      }
    };

    const handleCoreListenerError = () => {
      setMaintenanceLoading(false);
      setBannersLoading(false);
      setCategoriesLoading(false);
      setCouponsLoading(false);
      setStorefrontError(
        'Unable to reach the server to refresh storefront settings. Please check your connection and retry.'
      );
    };

    const safetyTimer = window.setTimeout(() => {
      setMaintenanceLoading(false);
      setBannersLoading(false);
      setCategoriesLoading(false);
      setCouponsLoading(false);
      if (
        !settingsSettled ||
        !bannersSettled ||
        !categoriesSettled ||
        !maintenanceSettled
      ) {
        setStorefrontError(
          'Unable to reach the server right now. Please check your connection and retry.'
        );
      }
    }, FIREBASE_LOAD_TIMEOUT_MS);

    const latestCachedBanners = getCachedBanners();
    const latestCachedSettings = getCachedSiteSettings();
    let hasBannersNode = latestCachedBanners?.hasBannersNode ?? false;
    let latestRtdbBanners: SiteSettings['banners'] =
      latestCachedBanners?.banners ?? [];
    let latestSettingsBanners: SiteSettings['banners'] =
      latestCachedSettings?.settings.banners ?? DEFAULT_SITE_SETTINGS.banners;
    let latestBannersEmpty = false;

    const resolveMergedBanners = () => {
      if (hasBannersNode) return latestRtdbBanners;
      if (latestBannersEmpty) return [];
      return latestSettingsBanners;
    };

    const unsubSettings = subscribeSiteSettings(
      (nextSettings, meta) => {
        settingsSettled = true;
        latestSettingsBanners = nextSettings.banners;
        latestBannersEmpty = meta.bannersEmpty;
        const mergedSettings: SiteSettings = {
          ...nextSettings,
          banners: resolveMergedBanners(),
        };
        setSiteSettings(mergedSettings);
        saveCachedSiteSettings(mergedSettings);
        setBannersLoading(false);
        markAllCoreSettled();
      },
      handleCoreListenerError
    );
    const unsubThemeColor = subscribeThemeColor((nextThemeColor, meta) => {
      if (meta.isError) return;
      setLiveThemeColor(nextThemeColor);
      setSiteSettings((prev) => {
        const next = { ...prev, themeColor: nextThemeColor };
        saveCachedSiteSettings(next);
        return next;
      });
    });
    const unsubGlassEffect = subscribeGlassEffect((nextGlassEffect, meta) => {
      if (meta.isError) return;
      setLiveGlassEffect(nextGlassEffect);
      saveCachedGlassEffect(nextGlassEffect);
      setSiteSettings((prev) => {
        const next = { ...prev, glassEffect: nextGlassEffect };
        saveCachedSiteSettings(next);
        return next;
      });
    });
    const unsubMaintenance = subscribeMaintenanceSettings(
      (nextMaintenance, meta) => {
        if (meta.isError) return;
        maintenanceSettled = true;
        setMaintenanceSettings(nextMaintenance);
        saveCachedMaintenance(nextMaintenance);
        setMaintenanceLoading(false);
        markAllCoreSettled();
      },
      handleCoreListenerError
    );
    const unsubCategories = subscribeCategories(
      (nextCategories, meta) => {
        if (meta.isError) return;
        categoriesSettled = true;
        setCategories(nextCategories);
        setIsCategoriesDbBacked(meta.exists);
        saveCachedCategories(nextCategories, meta.exists);
        setCategoriesLoading(false);
        markAllCoreSettled();
      },
      handleCoreListenerError
    );
    const unsubBanners = subscribeRealtimeBanners(
      (rtdbBanners, exists) => {
        bannersSettled = true;
        hasBannersNode = exists;
        latestRtdbBanners = rtdbBanners;
        saveCachedBanners(rtdbBanners, exists);
        setSiteSettings((prev) => {
          const next = { ...prev, banners: resolveMergedBanners() };
          saveCachedSiteSettings(next);
          return next;
        });
        setBannersLoading(false);
        markAllCoreSettled();
      },
      handleCoreListenerError
    );

    const unsubCoupons = subscribeCoupons(
      (nextCoupons) => {
        setCoupons(nextCoupons);
        setCouponsLoading(false);
      },
      () => {
        setCouponsLoading(false);
      }
    );

    return () => {
      window.clearTimeout(safetyTimer);
      unsubSettings();
      unsubThemeColor();
      unsubGlassEffect();
      unsubMaintenance();
      unsubCategories();
      unsubBanners();
      unsubCoupons();
    };
  }, [settingsRetryKey]);

  useEffect(() => {
    let settled = false;
    setFeedLoading(true);
    setFeedError(null);
    const timeoutId = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        setFeedError('Unable to load recent orders right now. Please retry.');
        setFeedLoading(false);
      }
    }, FIREBASE_LOAD_TIMEOUT_MS);

    const unsubPublicFeed = subscribePublicFeed(
      (items) => {
        settled = true;
        window.clearTimeout(timeoutId);
        setFeedItems(items);
        setFeedError(null);
        setFeedLoading(false);
      },
      () => {
        settled = true;
        window.clearTimeout(timeoutId);
        setFeedItems([]);
        setFeedError('Unable to load recent orders from the server. Please retry.');
        setFeedLoading(false);
      }
    );

    return () => {
      window.clearTimeout(timeoutId);
      unsubPublicFeed();
    };
  }, [feedRetryKey]);

  useEffect(() => {
    // RTDB `games` is the single source for products and prices
    let settled = false;
    if (catalogProductsRef.current.length === 0) {
      setCatalogLoading(true);
    }
    setCatalogError(null);

    const timeoutId = window.setTimeout(() => {
      if (!settled) {
        setCatalogError('Unable to load the top-up catalog right now. Please retry.');
        setCatalogLoading(false);
      }
    }, FIREBASE_LOAD_TIMEOUT_MS);

    const unsubGames = subscribeRealtimeGames(
      (rtdbGames, isRtdbBacked) => {
        settled = true;
        window.clearTimeout(timeoutId);
        setCatalogProducts(rtdbGames);
        setIsCatalogCloudBacked(isRtdbBacked);
        saveCachedCatalog(rtdbGames, isRtdbBacked);
        setCatalogError(null);
        setCatalogLoading(false);
      },
      () => {
        settled = true;
        window.clearTimeout(timeoutId);
        setCatalogError('Unable to load the top-up catalog from the database. Please retry.');
        setCatalogLoading(false);
      }
    );

    return () => {
      window.clearTimeout(timeoutId);
      unsubGames();
    };
  }, [catalogRetryKey]);

  useEffect(() => {
    let settled = false;
    setPaymentMethodsLoading(true);
    setPaymentMethodsError(null);
    const timeoutId = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        setPaymentMethodsError(
          'Unable to load payment numbers from the server. Please retry before sending money.'
        );
        setPaymentMethodsLoading(false);
      }
    }, 4500);

    const unsubPaymentMethods = subscribePaymentMethods(
      (methods) => {
        settled = true;
        window.clearTimeout(timeoutId);
        setPaymentMethods(methods);
        setPaymentMethodsError(null);
        setPaymentMethodsLoading(false);
      },
      () => {
        settled = true;
        window.clearTimeout(timeoutId);
        setPaymentMethods([]);
        setPaymentMethodsError(
          'Unable to load payment numbers from the server. Please retry before sending money.'
        );
        setPaymentMethodsLoading(false);
      }
    );

    return () => {
      window.clearTimeout(timeoutId);
      unsubPaymentMethods();
    };
  }, [paymentMethodsRetryKey]);

  useEffect(() => {
    let settled = false;
    setDepositMethodsLoading(true);
    setDepositMethodsError(null);
    const timeoutId = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        setDepositMethodsError(
          'Unable to load deposit methods from the server. Please retry before sending money.'
        );
        setDepositMethodsLoading(false);
      }
    }, 4500);

    const unsubDepositMethods = subscribeDepositMethods(
      (methods) => {
        settled = true;
        window.clearTimeout(timeoutId);
        setDepositMethods(methods);
        setDepositMethodsError(null);
        setDepositMethodsLoading(false);
      },
      () => {
        settled = true;
        window.clearTimeout(timeoutId);
        setDepositMethods([]);
        setDepositMethodsError(
          'Unable to load deposit methods from the server. Please retry before sending money.'
        );
        setDepositMethodsLoading(false);
      }
    );

    return () => {
      window.clearTimeout(timeoutId);
      unsubDepositMethods();
    };
  }, [depositMethodsRetryKey]);

  useEffect(() => {
    if (siteSettings.faviconUrl) {
      updateDocumentFavicon(siteSettings.faviconUrl);
    }
  }, [siteSettings.faviconUrl]);

  const effectiveThemeColor =
    liveThemeColor || siteSettings.themeColor || DEFAULT_THEME_COLOR;

  useEffect(() => {
    applyThemeColorToDocument(effectiveThemeColor);
  }, [effectiveThemeColor]);

  useEffect(() => {
    applyGlassEffectToDocument(liveGlassEffect);
  }, [liveGlassEffect]);

  useEffect(() => {
    if (authLoading) return;

    // Runs for every sign-out path (menu, admin, another tab, expired session)
    const uid = user?.uid ?? null;
    if (shouldDiscardCart(cartOwnerRef.current, uid)) {
      const empty = createEmptyCartState();
      cartStateRef.current = empty;
      setCartState(empty);
      clearCartFromStorage(); // the account's cloud cart is kept
      try {
        window.sessionStorage.removeItem('jolditopup_checkout_billing');
      } catch {
        // Ignore sessionStorage error
      }
      setCheckoutBilling(null);
      setCheckoutInitialStep(1);
    }
    cartOwnerRef.current = uid;
    setCartOwner(uid);

    if (!user) {
      setUserProfile(getEmptyUserProfile());
      setWalletBalance(0);
      setOrders([]);
      setOrdersHydratedUid(null);
      setDeposits([]);
      setRefundRequests([]);
      setTickets([]);
      setUserCouponUsages([]);
      return;
    }

    let cancelled = false;
    setOrdersLoading(true);
    setOrdersHydratedUid(null);
    setTicketsLoading(true);
    void Promise.all([
      ensureUserProfile(user),
      fetchUserOrders(user.uid),
      fetchUserDeposits(user.uid),
      fetchUserTickets(user.uid),
      fetchUserRefundRequests(user.uid),
      fetchUserCart(user.uid).catch((err) => {
        logError('load cart', err);
        showStoreToast('error', 'Could not load your saved cart. Please refresh.');
        return null;
      }),
      fetchUserCouponUsages(user.uid).catch((err) => {
        logError('load coupon usage', err);
        return [];
      }),
    ])
      .then(
        ([
          profile,
          cloudOrders,
          cloudDeposits,
          cloudTickets,
          cloudRefunds,
          cloudCart,
          cloudCouponUsages,
        ]) => {
          if (cancelled) return;
          setUserProfile(profile);
          setWalletBalance(profile.walletBalance);
          setOrders(cloudOrders);
          setDeposits(cloudDeposits);
          setTickets(cloudTickets);
          setRefundRequests(cloudRefunds);
          setUserCouponUsages(cloudCouponUsages);

          const mergedCart = mergeCartStates(cartStateRef.current, cloudCart);
          setCartState(mergedCart);
          saveCartToStorage(mergedCart);
          if (
            mergedCart.items.length > 0 ||
            mergedCart.couponCode ||
            (cloudCart && cloudCart.items.length > 0)
          ) {
            void saveUserCart(user, mergedCart).catch((err) => {
              console.warn('Cart sync save skipped:', err);
            });
          }
        }
      )
      .catch((err) => {
        console.error('Failed loading user data:', err);
      })
      .finally(() => {
        if (!cancelled) {
          setOrdersLoading(false);
          setOrdersHydratedUid(user.uid);
          setTicketsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authLoading, user]);

  useEffect(() => {
    saveCartToStorage(cartState);
  }, [cartState]);

  const handleSignIn = (
    mode: 'login' | 'register' = 'login',
    notice?: string
  ) => {
    setAuthError(null);
    setAuthNotice(notice || null);
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  };

  const syncBrowserUrl = (
    view: AppView,
    options?: { productId?: string; orderId?: string; replace?: boolean }
  ) => {
    const targetUrl = buildRouteUrlForView(view, {
      productId:
        options?.productId ?? (view === 'product' ? selectedProductId : undefined),
      orderId:
        options?.orderId ??
        (view === 'order-success' ? routeOrderId ?? undefined : undefined),
      currentPathname: window.location.pathname,
      currentHash: window.location.hash,
      currentSearch: window.location.search,
    });
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (currentUrl !== targetUrl) {
      if (options?.replace) {
        window.history.replaceState(null, '', targetUrl);
      } else {
        window.history.pushState(null, '', targetUrl);
      }
    }
  };

  useEffect(() => {
    if (
      !authLoading &&
      !user &&
      (isDashboardView(activeView) ||
        activeView === 'checkout' ||
        activeView === 'payment')
    ) {
      const msg =
        activeView === 'checkout' || activeView === 'payment'
          ? 'Please sign in to proceed to checkout.'
          : 'Please sign in to access your dashboard.';
      const fallbackView: AppView =
        activeView === 'checkout' || activeView === 'payment' ? 'cart' : 'home';
      setActiveView(fallbackView);
      syncBrowserUrl(fallbackView, { replace: true });
      handleSignIn('login', msg);
    } else if (!authLoading && !user && activeView === 'order-success' && !confirmedCheckout) {
      setActiveView('home');
      syncBrowserUrl('home', { replace: true });
      handleSignIn('login', 'Please sign in to view your order history.');
    }
  }, [authLoading, user, activeView, confirmedCheckout]);

  useEffect(() => {
    if (
      activeView !== 'order-success' ||
      confirmedCheckout ||
      authLoading ||
      !user ||
      ordersLoading ||
      ordersHydratedUid !== user.uid
    ) {
      return;
    }

    let matchedOrders: OrderRecord[] = [];
    if (routeOrderId) {
      matchedOrders = orders.filter(
        (ord) => ord.id === routeOrderId || ord.orderNumber === routeOrderId
      );
    } else {
      try {
        const rawIds = window.sessionStorage.getItem(LAST_ORDER_IDS_STORAGE_KEY);
        if (rawIds) {
          const parsedIds = JSON.parse(rawIds);
          if (Array.isArray(parsedIds) && parsedIds.length > 0) {
            const idSet = new Set(parsedIds.map((id) => String(id)));
            matchedOrders = orders.filter((ord) => idSet.has(ord.id));
          }
        }
      } catch {
        // Ignore sessionStorage read error
      }
    }

    if (matchedOrders.length > 0) {
      setConfirmedCheckout({ orders: matchedOrders });
      return;
    }

    setActiveView('orders');
    syncBrowserUrl('orders', { replace: true });
  }, [
    activeView,
    confirmedCheckout,
    authLoading,
    user,
    ordersLoading,
    ordersHydratedUid,
    orders,
    routeOrderId,
  ]);

  const handleSignOut = async () => {
    try {
      await signOutUser();
      setAdminVerifying(false);
      setAdminLoginDeniedEmail(null);
      setConfirmedCheckout(null);
      setRouteOrderId(null);
      try {
        window.sessionStorage.removeItem(LAST_ORDER_IDS_STORAGE_KEY);
      } catch {
        // Ignore sessionStorage error
      }
      if (
        isAdminRouteView(activeView) ||
        isDashboardView(activeView) ||
        activeView === 'checkout' ||
        activeView === 'payment' ||
        activeView === 'order-success'
      ) {
        setActiveView('home');
        syncBrowserUrl('home', { replace: true });
      }
    } catch {
      // Ignore sign out error
    }
  };

  const openProduct = (productId: string) => {
    setSelectedProductId(productId);
    setAdminLoginDeniedEmail(null);
    setAdminVerifying(false);
    setActiveView('product');
    syncBrowserUrl('product', { productId });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateView = (view: AppView) => {
    if (isDashboardView(view) && !user) {
      handleSignIn('login', 'Please sign in to access your dashboard.');
      return;
    }
    if ((view === 'checkout' || view === 'payment') && !user) {
      handleSignIn('login', 'Please sign in to proceed to checkout.');
      return;
    }
    setActiveView(view);
    if (isAdminRouteView(view)) {
      setAdminLoginDeniedEmail(null);
    } else {
      setAdminLoginDeniedEmail(null);
      setAdminVerifying(false);
    }
    syncBrowserUrl(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const scrollToGames = () => {
    setActiveView('home');
    setAdminLoginDeniedEmail(null);
    setAdminVerifying(false);
    syncBrowserUrl('home');
    window.setTimeout(() => {
      const target = document.getElementById('games-catalog');
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 60);
  };

  const handleHeroNavigate = (rawTarget: string) => {
    const target = rawTarget.trim();
    if (!target) return;
    if (
      target === '#games-catalog' ||
      target === '/#games-catalog' ||
      target === '#catalog'
    ) {
      scrollToGames();
      return;
    }
    if (target.startsWith('#') || target.startsWith('/')) {
      try {
        const parsedUrl = new URL(target, window.location.origin);
        const resolved = resolveRouteStateFromUrl(
          parsedUrl.pathname,
          parsedUrl.hash,
          parsedUrl.search
        );
        if (resolved.view === 'product' && resolved.productId) {
          openProduct(resolved.productId);
          return;
        }
        if (resolved.view !== 'home') {
          navigateView(resolved.view);
          return;
        }
        if (parsedUrl.hash) {
          const el = document.getElementById(parsedUrl.hash.slice(1));
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            return;
          }
        }
      } catch {
        // Fallback to home view below
      }
      navigateView('home');
      return;
    }
    openProduct(target);
  };

  const visibleCategories = useMemo(
    () => getVisibleCategoriesForStorefront(categories),
    [categories]
  );

  useEffect(() => {
    if (categoriesLoading || selectedCategory === 'all') return;
    const stillVisible = visibleCategories.some(
      (c) =>
        c.slug.toLowerCase() === selectedCategory.toLowerCase() ||
        c.id.toLowerCase() === selectedCategory.toLowerCase() ||
        c.name.toLowerCase() === selectedCategory.toLowerCase()
    );
    if (!stillVisible) {
      setSelectedCategory('all');
    }
  }, [categoriesLoading, selectedCategory, visibleCategories]);

  const visibleCatalog = useMemo(
    () => getVisibleStorefrontProducts(catalogProducts),
    [catalogProducts]
  );

  const selectedProduct = useMemo(
    () =>
      visibleCatalog.find((p) => p.id === selectedProductId) ??
      visibleCatalog[0] ??
      catalogProducts[0],
    [visibleCatalog, catalogProducts, selectedProductId]
  );

  const filteredCatalog = useMemo(() => {
    const activeSearch = searchQuery.trim() !== '';
    return filterProducts(
      visibleCatalog,
      activeSearch ? 'all' : selectedCategory,
      searchQuery,
      visibleCategories
    );
  }, [visibleCatalog, selectedCategory, searchQuery, visibleCategories]);

  const groupedSections = useMemo(() => {
    if (selectedCategory !== 'all' || searchQuery.trim() !== '') {
      return [];
    }
    return visibleCategories
      .map((cat) => ({
        id: cat.id,
        slug: cat.slug,
        label: cat.name,
        sectionTitle: cat.sectionTitle || cat.name,
        items: visibleCatalog.filter((p) =>
          doesProductMatchCategory(p, cat.slug, visibleCategories)
        ),
      }))
      .filter((sec) => sec.items.length > 0);
  }, [visibleCatalog, visibleCategories, selectedCategory, searchQuery]);

  const cartTotals = useMemo(
    () =>
      calculateCartTotals(cartState.items, cartState.couponCode, {
        dynamicCoupons: coupons,
        userUsages: userCouponUsages,
        userId: user?.uid,
      }),
    [cartState, coupons, userCouponUsages, user?.uid]
  );

  const commitCartState = (next: CartState) => {
    setCartState(next);
    saveCartToStorage(next);
    if (user) {
      void saveUserCart(user, next).catch((err) => {
        console.warn('Failed to sync cart with account:', err);
      });
    }
  };

  const handleAddToCart = (item: CartItem) => {
    const next = addItemToCartState(cartStateRef.current, item);
    commitCartState(next);
    showStoreToast('success', `${item.productTitle} (${item.packageLabel}) added to cart.`);
  };

  const handleBuyNow = (item: CartItem) => {
    const next = addItemToCartState(cartStateRef.current, item);
    commitCartState(next);
    navigateView('cart');
  };

  const handleCartUpdateQty = (itemId: string, nextQty: number) => {
    commitCartState(updateCartItemQty(cartStateRef.current, itemId, nextQty));
  };

  const handleCartRemoveItem = (itemId: string) => {
    commitCartState(removeCartItemById(cartStateRef.current, itemId));
  };

  const handleCartClear = () => {
    const empty = createEmptyCartState();
    setCartState(empty);
    clearCartFromStorage();
    if (user) {
      void clearUserCart(user).catch((err) => {
        console.warn('Failed to clear cloud cart:', err);
      });
    }
  };

  const handleCartApplyCoupon = (code: string) => {
    commitCartState({
      ...cartStateRef.current,
      couponCode: normalizeCouponCode(code),
      updatedAtMs: Date.now(),
    });
  };

  const handleCartRemoveCoupon = () => {
    commitCartState({
      ...cartStateRef.current,
      couponCode: '',
      updatedAtMs: Date.now(),
    });
  };

  const handleOrderCreated = (
    order: OrderRecord,
    feedItem: FeedItem,
    newWalletBalance?: number
  ) => {
    setOrders((prev) => [order, ...prev]);
    setFeedItems((prev) => selectLatestFeedItems([feedItem, ...prev].filter(isPublicFeedItem), 10));
    if (typeof newWalletBalance === 'number') {
      setWalletBalance(newWalletBalance);
      setUserProfile((prev) => ({ ...prev, walletBalance: newWalletBalance }));
    }
    const successText =
      siteSettings.general?.orderSuccessMessage?.trim() ||
      DEFAULT_GENERAL_SETTINGS.orderSuccessMessage;
    showStoreToast('success', successText);
  };

  const handleCartOrdersPlaced = (
    newOrders: OrderRecord[],
    newFeedItems: FeedItem[],
    newWalletBalance?: number,
    billing?: BillingDetails
  ) => {
    setOrders((prev) => [...newOrders, ...prev]);
    setFeedItems((prev) => selectLatestFeedItems([...newFeedItems, ...prev].filter(isPublicFeedItem), 10));
    if (typeof newWalletBalance === 'number') {
      setWalletBalance(newWalletBalance);
      setUserProfile((prev) => ({ ...prev, walletBalance: newWalletBalance }));
    }
    const empty = createEmptyCartState();
    setCartState(empty);
    clearCartFromStorage();
    if (user) {
      void fetchUserCouponUsages(user.uid)
        .then((nextUsages) => setUserCouponUsages(nextUsages))
        .catch((err) => {
                      logError('refresh account data', err);
                      showStoreToast('error', 'Could not refresh your account. Please reload the page.');
                    });
    }
    try {
      window.sessionStorage.removeItem('jolditopup_checkout_billing');
      const orderIds = newOrders.map((ord) => ord.id).filter(Boolean);
      if (orderIds.length > 0) {
        window.sessionStorage.setItem(
          LAST_ORDER_IDS_STORAGE_KEY,
          JSON.stringify(orderIds)
        );
      }
    } catch {
      // Ignore sessionStorage error
    }
    const primaryOrderId = newOrders[0]?.id ?? null;
    setRouteOrderId(primaryOrderId);
    setCheckoutBilling(null);
    setCheckoutInitialStep(1);
    setConfirmedCheckout({ orders: newOrders, billing });
    setActiveView('order-success');
    syncBrowserUrl('order-success', { orderId: primaryOrderId ?? undefined });
    window.scrollTo({ top: 0, behavior: 'smooth' });
    const successText =
      siteSettings.general?.orderSuccessMessage?.trim() ||
      DEFAULT_GENERAL_SETTINGS.orderSuccessMessage;
    showStoreToast('success', successText);
  };

  const handleDepositCompleted = (deposit: DepositRecord, newBalance?: number) => {
    setDeposits((prev) => [deposit, ...prev]);
    if (typeof newBalance === 'number') {
      setWalletBalance(newBalance);
      setUserProfile((prev) => ({ ...prev, walletBalance: newBalance }));
    }
  };

  const handleProfileUpdated = (next: UserProfile) => {
    setUserProfile(next);
  };

  const handleTicketSubmitted = (ticket: SupportTicket) => {
    setTickets((prev) => [ticket, ...prev]);
  };

  const handleRefundRequested = (refund: RefundRequest) => {
    setRefundRequests((prev) => [
      refund,
      ...prev.filter((r) => r.id !== refund.id),
    ]);
  };

  const handleAdminRefundProcessed = (
    refund: RefundRequest,
    nextStatus: 'Approved' | 'Rejected',
    nextBalance?: number,
    orderUpdated?: boolean
  ) => {
    if (!user || refund.userId !== user.uid) return;
    setRefundRequests((prev) =>
      prev.map((r) =>
        r.id === refund.id
          ? { ...r, status: nextStatus, resolvedAtMs: Date.now() }
          : r
      )
    );
    if (typeof nextBalance === 'number') {
      setWalletBalance(nextBalance);
      setUserProfile((prev) => ({ ...prev, walletBalance: nextBalance }));
    }
    if (orderUpdated) {
      setOrders((prev) =>
        prev.map((o) =>
          o.id === refund.orderId ? { ...o, status: 'Cancelled' } : o
        )
      );
    }
  };

  const renderProductCard = (product: TopupProduct) => {
    const minPrice = getMinProductPrice(product.packages);
    return (
      <button
        key={product.id}
        type="button"
        onClick={() => openProduct(product.id)}
        className="w-full group text-left bg-[var(--card-bg-dark)] border border-[var(--primary-border)]/50 glass-card-dark hover:border-[var(--primary-accent-light)] rounded-2xl p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-[var(--primary-color)]/20 flex items-center gap-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-accent-light)]"
      >
        <ProductArtwork
          product={product}
          badge={resolveGameBadge(product, siteSettings.general)}
          className="w-28 h-28 rounded-xl shrink-0"
        />
        <div className="min-w-0 flex-1 flex flex-col justify-between self-stretch py-0.5 gap-3">
          <div className="space-y-2 min-w-0">
            <h3 className="font-display text-base font-bold text-white group-hover:text-[var(--primary-accent-light)] transition-colors line-clamp-2 leading-snug">
              {product.title}
            </h3>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-400 text-slate-950 text-[11px] font-bold tracking-tight max-w-full truncate shadow-xs">
              <Layers className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{product.categoryLabel}</span>
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="hidden sm:inline text-[11px] font-medium text-slate-400 truncate">
              {product.deliverySpeed}
            </span>
            <span className="ml-auto font-mono-tabular text-xs font-bold px-3 py-1.5 rounded-lg bg-[var(--primary-dark)]/90 border border-[var(--primary-border)]/55 text-white shrink-0 whitespace-nowrap">
              {minPrice !== null ? `From ${formatBdt(minPrice)}` : 'Coming Soon'}
            </span>
          </div>
        </div>
      </button>
    );
  };

  const dashboardProfile: UserProfile = {
    ...userProfile,
    walletBalance,
  };

  const maintenanceGate = resolveMaintenanceGateState({
    maintenanceLoading,
    maintenanceEnabled: maintenanceSettings.enabled,
    isAdminRoute: isAdminRouteView(activeView),
    authLoading,
    isAuthenticated: Boolean(user),
    isAdmin,
    adminCheckLoading,
  });

  const routeTitlePrefix = isPolicyRouteView(activeView)
    ? POLICY_PAGE_META[activeView].title
    : undefined;
  const routeTitleSuffix =
    maintenanceGate === 'maintenance' ? 'Maintenance' : undefined;

  const {
    seoSettings,
    setSeoSettings: setLiveSeoSettings,
    metaTitle: effectiveSeoTitle,
    metaDescription: effectiveSeoDescription,
    activeDocumentTitle,
  } = useSeo({
    routeTitlePrefix,
    routeTitleSuffix,
  });

  const activeTitle = activeDocumentTitle || effectiveSeoTitle;

  if (maintenanceGate === 'loading') {
    return (
      <>
        <Helmet>
          <title>{activeTitle}</title>
          <meta name="description" content={effectiveSeoDescription} />
          <meta property="og:title" content={activeTitle} />
          <meta property="og:description" content={effectiveSeoDescription} />
          <meta name="twitter:title" content={activeTitle} />
          <meta name="twitter:description" content={effectiveSeoDescription} />
          {siteSettings.faviconUrl && (
            <link rel="icon" href={siteSettings.faviconUrl} />
          )}
          {siteSettings.faviconUrl && (
            <link rel="shortcut icon" href={siteSettings.faviconUrl} />
          )}
        </Helmet>
        {isAdminRouteView(activeView) ? (
          <div
            role="status"
            aria-live="polite"
            aria-busy="true"
            className="min-h-screen w-full theme-page-dark bg-[var(--page-bg-dark)] flex items-center justify-center px-4 py-8"
          >
            <span className="sr-only">Checking administrator portal...</span>
            <div className="w-full max-w-md bg-[var(--card-bg-dark)] border theme-skeleton-border glass-card-dark rounded-2xl p-8 space-y-5">
              <div className="w-12 h-12 rounded-xl theme-skeleton animate-pulse motion-reduce:animate-none mx-auto" />
              <div className="space-y-2">
                <div className="h-3 w-40 rounded theme-skeleton animate-pulse motion-reduce:animate-none mx-auto" />
                <div className="h-7 w-44 rounded theme-skeleton animate-pulse motion-reduce:animate-none mx-auto" />
                <div className="h-4 w-64 rounded theme-skeleton animate-pulse motion-reduce:animate-none mx-auto" />
              </div>
              <div className="space-y-3 pt-2">
                <div className="h-11 w-full rounded-xl theme-skeleton animate-pulse motion-reduce:animate-none" />
                <div className="h-11 w-full rounded-xl theme-skeleton animate-pulse motion-reduce:animate-none" />
                <div className="h-11 w-full rounded-xl theme-skeleton animate-pulse motion-reduce:animate-none" />
              </div>
            </div>
          </div>
        ) : (
          <StorefrontLoadingSkeleton />
        )}
      </>
    );
  }

  if (maintenanceGate === 'maintenance') {
    return (
      <>
        <Helmet>
          <title>{activeTitle}</title>
          <meta name="description" content={effectiveSeoDescription} />
          <meta property="og:title" content={activeTitle} />
          <meta property="og:description" content={effectiveSeoDescription} />
          <meta name="twitter:title" content={activeTitle} />
          <meta name="twitter:description" content={effectiveSeoDescription} />
          {siteSettings.faviconUrl && (
            <link rel="icon" href={siteSettings.faviconUrl} />
          )}
          {siteSettings.faviconUrl && (
            <link rel="shortcut icon" href={siteSettings.faviconUrl} />
          )}
        </Helmet>
        <MaintenanceView
          siteTitle={activeTitle}
          logoUrl={siteSettings.logoUrl}
          faviconUrl={siteSettings.faviconUrl}
          maintenance={maintenanceSettings}
        />
      </>
    );
  }

  const isFullBleedAdminAuthGate =
    isAdminRouteView(activeView) && !(isAdmin && user && !adminVerifying);
  const isDarkCanvasPage =
    isFullBleedAdminAuthGate || !isAdminRouteView(activeView);

  return (
    <div
      id="top"
      className={`relative min-h-screen flex flex-col ${
        isDarkCanvasPage
          ? 'theme-page-dark bg-[var(--page-bg-dark)] text-[var(--text-primary-dark)]'
          : 'theme-page bg-[var(--page-bg)] text-[var(--text-primary)]'
      }`}
    >
      {isDarkCanvasPage && <ParticleBackground />}
      {maintenanceSettings.enabled && isAdmin && (
        <div
          role="status"
          className="fixed bottom-3 left-3 z-50 px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold shadow-lg"
        >
          Maintenance mode is ON. Customers cannot use the store.
        </div>
      )}
      <Helmet>
        <title>{activeTitle}</title>
        <meta name="description" content={effectiveSeoDescription} />
        <meta property="og:title" content={activeTitle} />
        <meta property="og:description" content={effectiveSeoDescription} />
        <meta name="twitter:title" content={activeTitle} />
        <meta name="twitter:description" content={effectiveSeoDescription} />
        {siteSettings.faviconUrl && (
          <link rel="icon" href={siteSettings.faviconUrl} />
        )}
        {siteSettings.faviconUrl && (
          <link rel="shortcut icon" href={siteSettings.faviconUrl} />
        )}
      </Helmet>
      {!isFullBleedAdminAuthGate && (
        <Navbar
          activeView={activeView}
          onNavigate={navigateView}
          onScrollToGames={scrollToGames}
          user={user}
          isAdmin={isAdmin}
          walletBalance={walletBalance}
          cartCount={cartTotals.itemCount}
          authLoading={authLoading}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          faviconUrl={siteSettings.faviconUrl}
          logoUrl={siteSettings.logoUrl}
          siteTitle={siteSettings.siteTitle}
        />
      )}

      {!isFullBleedAdminAuthGate && siteSettings.noticeBar?.isEnabled !== false && (
        <div
          role="region"
          aria-label="Service notice"
          className="relative z-10 bg-[var(--primary-dark)] text-[var(--primary-on)] text-xs py-2 px-4 shadow-inner overflow-hidden"
        >
          <div className="max-w-6xl mx-auto flex items-center gap-3">
            <span className="inline-flex items-center px-2 py-0.5 rounded bg-[var(--primary-color)] text-[var(--primary-on)] font-bold text-[10px] tracking-wider uppercase shrink-0 border border-[var(--primary-border)]/70">
              Notice
            </span>
            <div className="notice-marquee-viewport flex-1 min-w-0">
              <div className="notice-marquee-track font-medium text-white/95">
                <span className="pr-16">
                  {siteSettings.noticeBar?.text ||
                    '২৪/৭ অর্ডার গ্রহণ করা হয় · UID টপ-আপ সাধারণত ১–১০ মিনিটে এবং ম্যানুয়াল অর্ডার ১০–৩০ মিনিটে ডেলিভারি হয়। পেমেন্ট: bKash, Nagad, Rocket ও Upay।'}
                </span>
                <span className="pr-16" aria-hidden="true">
                  {siteSettings.noticeBar?.text ||
                    '২৪/৭ অর্ডার গ্রহণ করা হয় · UID টপ-আপ সাধারণত ১–১০ মিনিটে এবং ম্যানুয়াল অর্ডার ১০–৩০ মিনিটে ডেলিভারি হয়। পেমেন্ট: bKash, Nagad, Rocket ও Upay।'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {!isFullBleedAdminAuthGate && authError && (
        <div className="relative z-10 max-w-6xl mx-auto w-full px-4 sm:px-6 pt-4">
          <div
            role="alert"
            className="bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium px-4 py-2.5 rounded-xl flex items-center justify-between gap-3"
          >
            <span>{authError}</span>
            <button
              type="button"
              onClick={() => setAuthError(null)}
              aria-label="Dismiss alert"
              className="text-rose-600 hover:text-rose-900 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <main
        className={
          isFullBleedAdminAuthGate
            ? 'relative z-10 flex-1 w-full flex items-center justify-center px-4 py-8 sm:py-12'
            : 'relative z-10 flex-1 max-w-6xl mx-auto w-full px-4 sm:px-6 py-6 sm:py-8 space-y-8'
        }
      >
        {userProfile.isBanned && (
          <div
            role="alert"
            className="bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm font-medium px-4 py-3 rounded-xl"
          >
            Your account is currently suspended from placing orders or deposits. Open Support Tickets to contact an administrator.
          </div>
        )}

        {activeView === 'home' && (
          <>
            {storefrontError && (
              <section
                role="alert"
                data-testid="storefront-error-banner"
                className="bg-rose-950/35 border border-rose-500/40 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 text-xs sm:text-sm text-rose-200">
                  <AlertTriangle className="w-4 h-4 sm:w-5 sm:h-5 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-white">Connection Timeout</p>
                    <p className="text-xs text-rose-200/90 mt-0.5">{storefrontError}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setStorefrontError(null);
                    setCatalogError(null);
                    setFeedError(null);
                    if (catalogProductsRef.current.length === 0) {
                      setCatalogLoading(true);
                    }
                    setSettingsRetryKey((prev) => prev + 1);
                    setCatalogRetryKey((prev) => prev + 1);
                    setFeedRetryKey((prev) => prev + 1);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Retry</span>
                </button>
              </section>
            )}

            <HeroCarousel
              slides={siteSettings.banners}
              general={siteSettings.general}
              loading={bannersLoading}
              onSelectProduct={openProduct}
              onNavigate={handleHeroNavigate}
              onScrollToGames={scrollToGames}
            />

            {/* Search & Category Filter Bar */}
            <section
              id="games-catalog"
              aria-label="Product categories and search"
              className="space-y-4 scroll-mt-20"
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                {categoriesLoading ? (
                  <SkeletonCategoryBar />
                ) : (
                  <div
                    role="tablist"
                    aria-label="Product categories"
                    className="flex flex-nowrap items-center gap-2 overflow-x-auto no-scrollbar scroll-smooth min-w-0 w-full pb-1 md:pb-0"
                  >
                    <button
                      key={ALL_SERVICES_CATEGORY.id}
                      type="button"
                      role="tab"
                      aria-selected={selectedCategory === 'all'}
                      onClick={() => setSelectedCategory('all')}
                      className={`px-4 py-2 min-h-[40px] text-xs font-bold rounded-full whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                        selectedCategory === 'all'
                          ? 'bg-[var(--primary-color)] text-[var(--primary-on)] border border-[var(--primary-accent-light)]/75 shadow-md shadow-[var(--primary-color)]/30'
                          : 'bg-[var(--card-bg-dark)] border border-[var(--primary-border)]/45 text-slate-200 hover:bg-[var(--primary-color)]/25 hover:border-[var(--primary-accent-light)] hover:text-white'
                      }`}
                    >
                      {ALL_SERVICES_CATEGORY.name}
                    </button>
                    {visibleCategories.map((cat) => {
                      const active = selectedCategory === cat.slug;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setSelectedCategory(cat.slug)}
                          className={`inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-bold rounded-full whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                            active
                              ? 'bg-[var(--primary-color)] text-[var(--primary-on)] border border-[var(--primary-accent-light)]/75 shadow-md shadow-[var(--primary-color)]/30'
                              : 'bg-[var(--card-bg-dark)] border border-[var(--primary-border)]/45 text-slate-200 hover:bg-[var(--primary-color)]/25 hover:border-[var(--primary-accent-light)] hover:text-white'
                          }`}
                        >
                          {cat.icon && (
                            <span aria-hidden="true" className="text-xs leading-none">
                              {cat.icon}
                            </span>
                          )}
                          <span>{cat.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="relative w-full md:w-72 shrink-0">
                  <label htmlFor="catalog-search-input" className="sr-only">
                    Search games, vouchers, or packages
                  </label>
                  <Search
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="catalog-search-input"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search your favorite games"
                    className="w-full pl-9 pr-8 py-2 text-sm bg-[var(--card-bg-dark)] text-white border border-[var(--card-border-dark)] rounded-full focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] focus:border-[var(--primary-accent-light)] placeholder:text-slate-400"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            </section>

            {catalogError && visibleCatalog.length > 0 && !storefrontError && (
              <section
                role="alert"
                data-testid="catalog-stale-banner"
                className="bg-amber-950/35 border border-amber-500/40 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-2.5 text-xs text-amber-100">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>Showing saved catalog data. {catalogError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setCatalogRetryKey((prev) => prev + 1)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Retry</span>
                </button>
              </section>
            )}

            {/* Categorized Sections or Filtered Results */}
            {catalogLoading && visibleCatalog.length === 0 ? (
              <section
                aria-label="Loading games catalog"
                role="status"
                aria-live="polite"
                aria-busy="true"
                className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-4 sm:p-5 space-y-4"
              >
                <span className="sr-only">Loading games and services...</span>
                <div className="flex items-center justify-between gap-4 border-b theme-skeleton-border pb-2.5">
                  <div className="h-5 w-44 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
                  <div className="h-3.5 w-20 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <SkeletonCard key={idx} variant="game" />
                  ))}
                </div>
              </section>
            ) : catalogError && visibleCatalog.length === 0 ? (
              <section
                role="alert"
                data-testid="catalog-error-banner"
                className="bg-rose-950/35 border border-rose-500/40 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3 text-sm text-rose-200">
                  <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-white">Catalog Unavailable</p>
                    <p className="text-xs text-rose-200/90 mt-0.5">{catalogError}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCatalogLoading(true);
                    setCatalogRetryKey((prev) => prev + 1);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Retry</span>
                </button>
              </section>
            ) : groupedSections.length > 0 ? (
              <div className="space-y-10">
                {groupedSections.map((section) => (
                  <section
                    key={section.id}
                    aria-label={section.sectionTitle}
                    className="space-y-4"
                  >
                    <div className="flex items-center justify-between gap-4 border-b border-[var(--card-border-dark)] pb-3">
                      <div className="flex items-center gap-2.5">
                        <span
                          aria-hidden="true"
                          className="w-8 h-8 rounded-full bg-[var(--primary-color)] text-[var(--primary-on)] flex items-center justify-center shrink-0 shadow-md shadow-[var(--primary-color)]/30"
                        >
                          <Gamepad2 className="w-4 h-4" />
                        </span>
                        <h2 className="font-display text-lg sm:text-xl font-extrabold uppercase tracking-wide text-white">
                          {section.sectionTitle}
                        </h2>
                      </div>
                      <span className="text-xs font-medium text-slate-400 shrink-0">
                        {section.items.length} services
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {section.items.map(renderProductCard)}
                    </div>
                  </section>
                ))}
              </div>
            ) : (
              <section aria-label="Filtered products" className="space-y-4">
                <div className="flex items-center justify-between gap-4 border-b border-[var(--card-border-dark)] pb-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className="w-8 h-8 rounded-full bg-[var(--primary-color)] text-[var(--primary-on)] flex items-center justify-center shrink-0 shadow-md shadow-[var(--primary-color)]/30"
                    >
                      <Gamepad2 className="w-4 h-4" />
                    </span>
                    <h2 className="font-display text-lg sm:text-xl font-extrabold uppercase tracking-wide text-white">
                      {searchQuery.trim() !== ''
                        ? 'Search Results'
                        : (visibleCategories.find((c) => c.slug === selectedCategory)
                            ?.sectionTitle ??
                          visibleCategories.find((c) => c.slug === selectedCategory)
                            ?.name ??
                          'Search Results')}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory('all');
                      setSearchQuery('');
                    }}
                    className="text-xs font-semibold text-[var(--primary-accent-light)] hover:text-white hover:underline cursor-pointer"
                  >
                    Show All Services
                  </button>
                </div>

                {filteredCatalog.length === 0 ? (
                  <div className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-10 text-center">
                    <p className="font-display text-base font-bold text-white">
                      No matching top-up services found
                    </p>
                    <p className="mt-1 text-sm text-slate-300">
                      Try another keyword like Free Fire, PUBG, UC, or Canva.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory('all');
                        setSearchQuery('');
                      }}
                      className="mt-4 px-5 py-2 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-[var(--primary-on)] text-xs font-bold rounded-full cursor-pointer"
                    >
                      Reset Filters
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filteredCatalog.map(renderProductCard)}
                  </div>
                )}
              </section>
            )}

            <LatestOrdersFeed
              items={feedItems}
              loading={feedLoading}
              error={feedError}
              onRetry={() => setFeedRetryKey((prev) => prev + 1)}
            />
          </>
        )}

        {activeView === 'product' &&
          (selectedProduct ? (
            <ProductOrderView
              key={selectedProduct.id}
              product={selectedProduct}
              user={user}
              walletBalance={walletBalance}
              mfsChannels={mfsChannels}
              generalSettings={siteSettings.general}
              gameDescriptionSettings={siteSettings.gameDescription}
              isBanned={Boolean(userProfile.isBanned)}
              defaultPlayerUid={getDefaultUidForProduct(
                selectedProduct.id,
                userProfile.defaultFreeFireUid,
                userProfile.defaultPubgUid
              )}
              onBack={() => navigateView('home')}
              onOrderCreated={handleOrderCreated}
              onOrderError={(msg) => showStoreToast('error', msg)}
              onGoToOrders={() => navigateView('orders')}
              onGoToWallet={() => navigateView('wallet')}
              onRequestSignIn={() => handleSignIn('login', 'Please sign in to place an order.')}
              onAddToCart={handleAddToCart}
              onBuyNow={handleBuyNow}
              onGoToCart={() => navigateView('cart')}
            />
          ) : catalogLoading ? (
            <SkeletonCard variant="game" />
          ) : catalogError ? (
            <section
              role="alert"
              className="bg-rose-950/35 border border-rose-500/40 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-start gap-3 text-sm text-rose-200">
                <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{catalogError}</span>
              </div>
              <button
                type="button"
                onClick={() => setCatalogRetryKey((prev) => prev + 1)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Retry</span>
              </button>
            </section>
          ) : null)}

        {activeView === 'cart' && (
          <CartView
            cart={cartState}
            user={user}
            walletBalance={walletBalance}
            mfsChannels={mfsChannels}
            generalSettings={siteSettings.general}
            coupons={coupons}
            couponsLoading={couponsLoading}
            userUsages={userCouponUsages}
            isBanned={Boolean(userProfile.isBanned)}
            onUpdateQuantity={handleCartUpdateQty}
            onRemoveItem={handleCartRemoveItem}
            onClearCart={handleCartClear}
            onApplyCoupon={handleCartApplyCoupon}
            onRemoveCoupon={handleCartRemoveCoupon}
            onBackToStore={() => navigateView('home')}
            onGoToOrders={() => navigateView('orders')}
            onGoToWallet={() => navigateView('wallet')}
            onProceedToCheckout={() => {
              setCheckoutInitialStep(1);
              navigateView('checkout');
            }}
            onRequestSignIn={(notice) =>
              handleSignIn('login', notice || 'Please sign in to proceed to checkout.')
            }
            onOrdersPlaced={handleCartOrdersPlaced}
            onError={(msg) => showStoreToast('error', msg)}
          />
        )}

        {(activeView === 'checkout' || activeView === 'payment') && (
          <CheckoutView
            key="checkout-flow"
            cart={cartState}
            user={user}
            profile={dashboardProfile}
            walletBalance={walletBalance}
            mfsChannels={mfsChannels}
            paymentMethods={paymentMethods}
            paymentMethodsLoading={paymentMethodsLoading}
            paymentMethodsError={paymentMethodsError}
            onRetryPaymentMethods={() => setPaymentMethodsRetryKey((prev) => prev + 1)}
            coupons={coupons}
            couponsLoading={couponsLoading}
            userUsages={userCouponUsages}
            automatedGateways={siteSettings.paymentGateways}
            generalSettings={siteSettings.general}
            supportSettings={siteSettings.support}
            brandLogoUrl={siteSettings.logoUrl || siteSettings.faviconUrl}
            isBanned={Boolean(userProfile.isBanned)}
            initialStep={activeView === 'payment' ? 3 : checkoutInitialStep}
            initialBilling={checkoutBilling}
            onApplyCoupon={handleCartApplyCoupon}
            onRemoveCoupon={handleCartRemoveCoupon}
            onGoToPayment={(cleanBilling) => {
              setCheckoutBilling(cleanBilling);
              try {
                window.sessionStorage.setItem(
                  'jolditopup_checkout_billing',
                  JSON.stringify(cleanBilling)
                );
              } catch {
                // Ignore sessionStorage error
              }
              navigateView('payment');
            }}
            onStepChange={(nextStep) => {
              if (nextStep < 3) {
                setCheckoutInitialStep(nextStep);
                if (activeView === 'payment') {
                  navigateView('checkout');
                }
              } else if (activeView === 'checkout' && nextStep === 3) {
                navigateView('payment');
              }
            }}
            onBackToCart={() => {
              setCheckoutInitialStep(1);
              navigateView('cart');
            }}
            onBackToStore={() => navigateView('home')}
            onGoToOrders={() => navigateView('orders')}
            onGoToWallet={() => navigateView('wallet')}
            onGoToSupport={() => navigateView('support')}
            onRequestSignIn={(notice) =>
              handleSignIn('login', notice || 'Please sign in to proceed to checkout.')
            }
            onProfileUpdated={handleProfileUpdated}
            onOrdersPlaced={handleCartOrdersPlaced}
            onError={(msg) => showStoreToast('error', msg)}
            onToast={showStoreToast}
          />
        )}

        {activeView === 'payment-success' && (
          <PaymentSuccessView
            user={user}
            authLoading={authLoading}
            paymentMethods={paymentMethods}
            onGoToWallet={() => navigateView('wallet')}
            onPaymentVerified={(_orders, result) => {
              if (result.type === 'deposit') {
                if (user) {
                  void ensureUserProfile(user)
                    .then((profile) => {
                      setUserProfile(profile);
                      setWalletBalance(profile.walletBalance);
                    })
                    .catch((err) => {
                      logError('refresh account data', err);
                      showStoreToast('error', 'Could not refresh your account. Please reload the page.');
                    });
                  void fetchUserDeposits(user.uid)
                    .then((next) => setDeposits(next))
                    .catch((err) => {
                      logError('refresh account data', err);
                      showStoreToast('error', 'Could not refresh your account. Please reload the page.');
                    });
                }
                showStoreToast('success', 'Payment verified! Your wallet has been credited.');
                return;
              }
              handleCartClear();
              if (user) {
                void fetchUserOrders(user.uid)
                  .then((nextOrders) => setOrders(nextOrders))
                  .catch((err) => {
                      logError('refresh account data', err);
                      showStoreToast('error', 'Could not refresh your account. Please reload the page.');
                    });
                void fetchUserCouponUsages(user.uid)
                  .then((nextUsages) => setUserCouponUsages(nextUsages))
                  .catch((err) => {
                      logError('refresh account data', err);
                      showStoreToast('error', 'Could not refresh your account. Please reload the page.');
                    });
              }
              showStoreToast(
                'success',
                'JoldiTopUp Automatic Gateway payment verified! Your order is now being processed.'
              );
            }}
            onRequestSignIn={(notice) =>
              handleSignIn(
                'login',
                notice || 'Please sign in to verify your JoldiTopUp Automatic Gateway payment.'
              )
            }
            onGoToOrders={() => navigateView('orders')}
            onBackToCheckout={() => navigateView('checkout')}
            onContinueShopping={() => navigateView('home')}
          />
        )}

        {activeView === 'order-success' &&
          (confirmedCheckout ? (
            <OrderSuccessView
              orders={confirmedCheckout.orders}
              billing={confirmedCheckout.billing}
              paymentMethods={paymentMethods}
              onGoToOrders={() => navigateView('orders')}
              onContinueShopping={() => {
                setConfirmedCheckout(null);
                setRouteOrderId(null);
                try {
                  window.sessionStorage.removeItem(LAST_ORDER_IDS_STORAGE_KEY);
                } catch {
                  // Ignore sessionStorage error
                }
                navigateView('home');
              }}
            />
          ) : (
            <section
              role="status"
              aria-live="polite"
              aria-busy="true"
              data-testid="order-success-loading"
              className="max-w-2xl mx-auto py-8"
            >
              <div className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-8 text-center space-y-3 shadow-2xl">
                <p className="font-display text-lg font-bold text-white">
                  Loading order confirmation...
                </p>
                <p className="text-sm text-slate-400">
                  Retrieving your latest order details from your account.
                </p>
              </div>
            </section>
          ))}

        {isPolicyRouteView(activeView) && (
          <PolicyPageView
            policyKey={activeView}
            policies={siteSettings.policies}
            siteTitle={siteSettings.siteTitle}
            onBackToHome={() => navigateView('home')}
            onNavigatePolicy={(nextPolicy) => navigateView(nextPolicy)}
          />
        )}

        {isDashboardView(activeView) && (
          <UserDashboard
            activeTab={activeView}
            onSelectTab={(tab) => navigateView(tab)}
            onBackToStore={() => navigateView('home')}
            user={user}
            profile={dashboardProfile}
            mfsChannels={mfsChannels}
            paymentMethods={paymentMethods}
            depositMethods={depositMethods}
            depositMethodsLoading={depositMethodsLoading}
            depositMethodsError={depositMethodsError}
            onRetryDepositMethods={() => setDepositMethodsRetryKey((prev) => prev + 1)}
            orders={orders}
            ordersLoading={ordersLoading}
            deposits={deposits}
            refundRequests={refundRequests}
            tickets={tickets}
            ticketsLoading={ticketsLoading}
            supportSettings={siteSettings.support}
            generalSettings={siteSettings.general}
            brandLogoUrl={siteSettings.logoUrl || siteSettings.faviconUrl}
            onProfileUpdated={handleProfileUpdated}
            onDepositCompleted={handleDepositCompleted}
            onTicketSubmitted={handleTicketSubmitted}
            onRefundRequested={handleRefundRequested}
            onRequestSignIn={() => handleSignIn('login', 'Please sign in to access your dashboard.')}
            onToast={showStoreToast}
          />
        )}

        {isAdminRouteView(activeView) &&
          (!adminVerifying && (authLoading || (user && adminCheckLoading)) ? (
            <section
              aria-label="Verifying administrator access"
              className="w-full max-w-md mx-auto bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center space-y-2.5 shadow-2xl"
            >
              <p className="font-display text-lg font-bold text-white">
                Verifying Administrator Access...
              </p>
              <p className="text-sm text-slate-400">
                Checking account permissions for your session.
              </p>
            </section>
          ) : isAdmin && user && !adminVerifying ? (
            <AdminPanel
              currentAdminUid={user.uid}
              currentAdminEmail={user.email ?? ''}
              siteSettings={{ ...siteSettings, seo: seoSettings }}
              maintenanceSettings={maintenanceSettings}
              categories={categories}
              isCategoriesDbBacked={isCategoriesDbBacked}
              catalogProducts={catalogProducts}
              isCatalogCloudBacked={isCatalogCloudBacked}
              paymentMethods={paymentMethods}
              depositMethods={depositMethods}
              coupons={coupons}
              couponsLoading={couponsLoading}
              onSiteSettingsUpdated={(next) => {
                setSiteSettings(next);
                saveCachedSiteSettings(next);
                saveCachedBanners(next.banners, next.banners.length > 0);
                if (next.themeColor) {
                  setLiveThemeColor(next.themeColor);
                }
                if (next.glassEffect) {
                  setLiveGlassEffect(next.glassEffect);
                  saveCachedGlassEffect(next.glassEffect);
                }
                if (next.seo) {
                  setLiveSeoSettings(next.seo);
                }
              }}
              onMaintenanceUpdated={(next) => {
                setMaintenanceSettings(next);
                saveCachedMaintenance(next);
              }}
              onCategoriesUpdated={(next, dbBacked) => {
                setCategories(next);
                setIsCategoriesDbBacked(dbBacked);
                saveCachedCategories(next, dbBacked);
              }}
              onCatalogUpdated={(next, cloudBacked) => {
                setCatalogProducts(next);
                setIsCatalogCloudBacked(cloudBacked);
                saveCachedCatalog(next, cloudBacked);
              }}
              onPaymentMethodsUpdated={(next) => setPaymentMethods(next)}
              onSaveDepositMethods={handleSaveDepositMethods}
              onCouponsUpdated={(next) => setCoupons(next)}
              onRefundProcessed={handleAdminRefundProcessed}
              onBackToStore={() => navigateView('home')}
            />
          ) : adminLoginDeniedEmail || (user && !isAdmin && !adminVerifying) ? (
            <section
              aria-label="Admin access restricted"
              className="relative w-full max-w-md mx-auto"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none fixed inset-0 overflow-hidden"
              >
                <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[34rem] h-[20rem] rounded-full bg-rose-600/15 blur-3xl" />
              </div>
              <div className="relative z-10 bg-slate-900/95 border border-slate-800 rounded-2xl p-7 sm:p-8 text-center space-y-5 shadow-2xl">
                <div className="w-12 h-12 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-400 flex items-center justify-center mx-auto">
                  <Lock className="w-6 h-6" aria-hidden="true" />
                </div>
                <div className="space-y-1.5">
                  <p className="font-mono-tabular text-xs font-bold text-rose-400 uppercase tracking-wider">
                    403 · Admin Access Restricted
                  </p>
                  <h1 className="font-display text-2xl font-bold text-white">
                    Administrator Privileges Required
                  </h1>
                  <p className="text-sm text-slate-400">
                    {adminLoginDeniedEmail
                      ? `${adminLoginDeniedEmail} is not authorized as an administrator and has been signed out. Only authorized administrators can access this panel.`
                      : `Signed in as ${user?.email ?? 'regular user'}. Only authorized administrators can access this panel.`}
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={async () => {
                      if (user) {
                        await signOutUser();
                      }
                      setAdminLoginDeniedEmail(null);
                      setAdminVerifying(false);
                    }}
                    className="w-full sm:w-auto px-4 py-2.5 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-[var(--primary-on)] text-sm font-semibold rounded-xl cursor-pointer transition-colors"
                  >
                    {user ? 'Sign Out & Admin Sign In' : 'Back to Admin Sign In'}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateView('home')}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold rounded-xl cursor-pointer transition-colors"
                  >
                    <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                    <span>Return to Storefront</span>
                  </button>
                </div>
              </div>
            </section>
          ) : (
            <AdminLoginView
              siteTitle={siteSettings.siteTitle}
              verifyAdminAccess={verifyAdminAccess}
              signOutUser={signOutUser}
              onVerifyingStart={() => {
                setAdminVerifying(true);
                setAdminLoginDeniedEmail(null);
              }}
              onVerifyingEnd={() => {
                setAdminVerifying(false);
              }}
              onAdminSuccess={() => {
                setAdminVerifying(false);
                setAdminLoginDeniedEmail(null);
                setActiveView('admin');
                syncBrowserUrl('admin', { replace: true });
              }}
              onAccessDenied={(attemptedEmail) => {
                setAdminVerifying(false);
                setAdminLoginDeniedEmail(attemptedEmail);
              }}
              onBackToStore={() => navigateView('home')}
            />
          ))}
      </main>

      {activeView === 'home' && (
        <HomepagePopup
          popup={siteSettings.popup}
          onNavigate={navigateView}
          onSelectProduct={openProduct}
        />
      )}

      <AuthModal
        open={authModalOpen}
        initialMode={authModalMode}
        initialNotice={authNotice}
        onClose={() => {
          setAuthModalOpen(false);
          setAuthNotice(null);
        }}
        onAuthenticated={() => {
          setAuthError(null);
          setAuthNotice(null);
        }}
      />

      {storeToast && (
        <div
          role={storeToast.type === 'error' ? 'alert' : 'status'}
          aria-live="polite"
          className={`fixed bottom-36 right-4 sm:bottom-24 sm:right-6 z-50 max-w-sm px-4 py-3 rounded-xl shadow-2xl border flex items-center gap-2.5 ${
            storeToast.type === 'error'
              ? 'bg-rose-950 border-rose-500/70 text-rose-50'
              : 'bg-[var(--card-bg-dark)] border-[var(--primary-border)]/70 glass-modal-dark text-white'
          }`}
        >
          {storeToast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
          )}
          <span className="text-xs font-semibold leading-snug flex-1">
            {storeToast.message}
          </span>
          <button
            type="button"
            onClick={() => setStoreToast(null)}
            aria-label="Dismiss message"
            className="text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {!isFullBleedAdminAuthGate && (
        <Footer
          onNavigate={navigateView}
          onSelectProduct={openProduct}
          user={user}
          onRequestSignIn={(notice) => handleSignIn('login', notice)}
          footer={siteSettings.footer}
          general={siteSettings.general}
          siteTitle={siteSettings.siteTitle}
          logoUrl={siteSettings.logoUrl}
          faviconUrl={siteSettings.faviconUrl}
        />
      )}

      {!isAdminRouteView(activeView) && (
        <WhatsAppFloatingButton
          whatsappNumber={siteSettings.support?.whatsappNumber}
        />
      )}
    </div>
  );
}
