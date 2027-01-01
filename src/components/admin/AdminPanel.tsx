import { logError } from '../../utils/logError';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BellRing,
  CheckCircle2,
  CreditCard,
  FileText,
  Flame,
  Gamepad2,
  Globe,
  Headphones,
  Image as ImageIcon,
  LayoutDashboard,
  Megaphone,
  Package,
  Receipt,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Sliders,
  SlidersHorizontal,
  Tags,
  TicketPercent,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  adjustUserWalletAdmin,
  backfillRecentFeedCustomerAliasesAdmin,
  decryptAllOrderCredentialsForCopyAdmin,
  fetchAdminAuditLogsAdmin,
  fetchAllDepositsAdmin,
  fetchAllOrdersAdmin,
  fetchAllRefundRequestsAdmin,
  fetchAllTicketsAdmin,
  fetchAllUsersAdmin,
  fetchPaymentTransactionsAdmin,
  fixLegacyGoogleUserEmailsAdmin,
  logAdminAuditActionAdmin,
  processRefundRequestAdmin,
  replyToTicketAdmin,
  revealOrderCredentialAdmin,
  savePaymentChannelsAdmin,
  toggleUserBanAdmin,
  updateOrderStatusAdmin,
  verifyDepositAdmin,
} from '../../services/adminService';
import {
  deleteBannerFromDbAndStorage,
  deleteGameRtdb,
  saveBannersRtdb,
  saveCategoriesRtdb,
  saveDepositMethodsRtdb,
  saveFooterSettingsRtdb,
  saveGameDescriptionRtdb,
  saveGamePackagesRtdb,
  saveGameRtdb,
  saveGeneralSettingsRtdb,
  saveGlassEffectRtdb,
  saveMaintenanceSettingsRtdb,
  saveNoticeBarRtdb,
  savePaymentGatewaysRtdb,
  savePaymentMethodsRtdb,
  savePoliciesSettingsRtdb,
  savePopupSettingsRtdb,
  saveSeoSettingsRtdb,
  saveSiteBrandingRtdb,
  saveSupportSettingsRtdb,
  saveThemeColorRtdb,
} from '../../services/realtimeCmsService';
import { clearAllStorefrontCaches } from '../../utils/storefrontCache';
import type {
  AdminAuditLogRecord,
  AutomatedGatewaySettings,
  CouponRecord,
  DepositMethodConfig,
  DepositRecord,
  FooterSettings,
  GameDescriptionSettings,
  GeneralSettings,
  GlassEffectSettings,
  HeroSlide,
  MaintenanceSettings,
  MfsChannel,
  OrderRecord,
  OrderStatus,
  PaymentMethodConfig,
  PaymentTransactionRecord,
  PolicyPagesSettings,
  PopupSettings,
  RefundRequest,
  SeoSettings,
  SiteSettings,
  StoreCategory,
  SupportSettings,
  SupportTicket,
  TicketStatus,
  TopupPackage,
  TopupProduct,
  UserProfile,
} from '../../types/store';
import {
  DEFAULT_MAINTENANCE_SETTINGS,
  formatClearDataSummary,
  formatResetSummary,
  isManualPaymentOrder,
} from '../../utils/adminLogic';
import { extractUserEmailsFromRecords } from '../../utils/userProfileSync';
import {
  ENCRYPTED_DETAIL_PLACEHOLDER,
  isSensitiveOrderDetailKey,
  PURGED_DETAIL_PLACEHOLDER,
} from '../../utils/cartLogic';
import {
  formatOrderCredentialsForClipboard,
  formatOrderDetailsForClipboard,
} from '../../utils/orderCopyFormat';
import { AdminSectionLoadingSkeleton } from '../Skeletons';
import { AdminBannerManager } from './AdminBannerManager';
import { AdminBrandingSection } from './AdminBrandingSection';
import { AdminCatalogSection } from './AdminCatalogSection';
import { AdminCategoriesSection } from './AdminCategoriesSection';
import { AdminCouponsSection } from './AdminCouponsSection';
import { AdminDangerZoneSection } from './AdminDangerZoneSection';
import { AdminDepositMethodsSection } from './AdminDepositMethodsSection';
import { AdminGeneralSettingsSection } from './AdminGeneralSettingsSection';
import { AdminNoticeBarSection } from './AdminNoticeBarSection';
import { AdminOrdersSection } from './AdminOrdersSection';
import { AdminOverviewSection } from './AdminOverviewSection';
import { AdminPackagesSection } from './AdminPackagesSection';
import { AdminPaymentGatewaySection } from './AdminPaymentGatewaySection';
import { AdminPaymentsSection } from './AdminPaymentsSection';
import { AdminPaymentTransactionsSection } from './AdminPaymentTransactionsSection';
import { AdminPoliciesSection } from './AdminPoliciesSection';
import { AdminPopupSection } from './AdminPopupSection';
import { AdminRefundsSection } from './AdminRefundsSection';
import { AdminSupportFooterSection } from './AdminSupportFooterSection';
import { AdminUsersSection } from './AdminUsersSection';
import { AdminAuditLogsSection } from './AdminAuditLogsSection';
import { MaintenanceStatusBanner } from './MaintenanceStatusBanner';

export type AdminSectionId =
  | 'overview'
  | 'orders'
  | 'coupons'
  | 'catalog'
  | 'packages'
  | 'users'
  | 'payments'
  | 'payment-transactions'
  | 'deposit-methods'
  | 'refunds'
  | 'notice'
  | 'branding'
  | 'banners'
  | 'categories'
  | 'popup'
  | 'gateway'
  | 'policies'
  | 'support-footer'
  | 'general'
  | 'audit-logs'
  | 'danger';

const VALID_ADMIN_SECTIONS = new Set<AdminSectionId>([
  'overview',
  'orders',
  'coupons',
  'catalog',
  'packages',
  'users',
  'payments',
  'payment-transactions',
  'deposit-methods',
  'refunds',
  'notice',
  'branding',
  'banners',
  'categories',
  'popup',
  'gateway',
  'policies',
  'support-footer',
  'general',
  'audit-logs',
  'danger',
]);

function getAdminSectionFromHash(): AdminSectionId {
  try {
    const hash = window.location.hash.toLowerCase();
    if (hash.startsWith('#admin/')) {
      const sub = hash.slice('#admin/'.length) as AdminSectionId;
      if (VALID_ADMIN_SECTIONS.has(sub)) return sub;
    }
  } catch {
    // Ignore URL hash errors
  }
  return 'overview';
}

interface AdminPanelProps {
  currentAdminUid: string;
  currentAdminEmail: string;
  siteSettings: SiteSettings;
  maintenanceSettings?: MaintenanceSettings;
  categories: StoreCategory[];
  isCategoriesDbBacked: boolean;
  catalogProducts: TopupProduct[];
  isCatalogCloudBacked: boolean;
  paymentMethods: PaymentMethodConfig[];
  depositMethods?: DepositMethodConfig[];
  coupons?: CouponRecord[];
  couponsLoading?: boolean;
  onSiteSettingsUpdated: (next: SiteSettings) => void;
  onMaintenanceUpdated?: (next: MaintenanceSettings) => void;
  onCategoriesUpdated: (next: StoreCategory[], dbBacked: boolean) => void;
  onCatalogUpdated: (next: TopupProduct[], cloudBacked: boolean) => void;
  onPaymentMethodsUpdated: (next: PaymentMethodConfig[]) => void;
  onSaveDepositMethods?: (methods: DepositMethodConfig[]) => Promise<void>;
  onCouponsUpdated?: (next: CouponRecord[]) => void;
  onRefundProcessed?: (
    refund: RefundRequest,
    nextStatus: 'Approved' | 'Rejected',
    nextBalance?: number,
    orderUpdated?: boolean
  ) => void;
  onBackToStore: () => void;
}

interface NavItem {
  id: AdminSectionId;
  label: string;
  icon: typeof LayoutDashboard;
  count?: number;
}

export function AdminPanel({
  currentAdminUid,
  currentAdminEmail,
  siteSettings,
  maintenanceSettings,
  categories,
  isCategoriesDbBacked,
  catalogProducts,
  isCatalogCloudBacked,
  paymentMethods,
  depositMethods = [],
  coupons = [],
  couponsLoading = false,
  onSiteSettingsUpdated,
  onMaintenanceUpdated,
  onCategoriesUpdated,
  onCatalogUpdated,
  onPaymentMethodsUpdated,
  onSaveDepositMethods,
  onCouponsUpdated,
  onRefundProcessed,
  onBackToStore,
}: AdminPanelProps) {
  const [section, setSection] = useState<AdminSectionId>(() =>
    getAdminSectionFromHash()
  );
  const [selectedPackageGameId, setSelectedPackageGameId] = useState<string>(
    () => catalogProducts[0]?.id ?? ''
  );
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [deposits, setDeposits] = useState<DepositRecord[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [refundRequests, setRefundRequests] = useState<RefundRequest[]>([]);
  const [paymentTransactions, setPaymentTransactions] = useState<
    PaymentTransactionRecord[]
  >([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogRecord[]>([]);
  const [auditLogsLoading, setAuditLogsLoading] = useState<boolean>(false);
  const [auditLogsLoaded, setAuditLogsLoaded] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [disablingMaintenance, setDisablingMaintenance] =
    useState<boolean>(false);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMsg(message);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 4000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const selectSection = useCallback((next: AdminSectionId) => {
    setSection(next);
    const targetHash = next === 'overview' ? '#admin' : `#admin/${next}`;
    if (window.location.hash.toLowerCase() !== targetHash) {
      window.location.hash = targetHash;
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const next = getAdminSectionFromHash();
      setSection(next);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    if (catalogProducts.length === 0) return;
    if (!catalogProducts.some((p) => p.id === selectedPackageGameId)) {
      setSelectedPackageGameId(catalogProducts[0].id);
    }
  }, [catalogProducts, selectedPackageGameId]);

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [
        allOrders,
        allUsers,
        allDeposits,
        allTickets,
        allRefunds,
        allPaymentTransactions,
      ] = await Promise.all([
        fetchAllOrdersAdmin(),
        fetchAllUsersAdmin(),
        fetchAllDepositsAdmin(),
        fetchAllTicketsAdmin(),
        fetchAllRefundRequestsAdmin(),
        fetchPaymentTransactionsAdmin().catch((err) => {
          logError('load payment transactions', err);
          setLoadError('Payment transactions could not be loaded. Please retry.');
          return [];
        }),
      ]);
      setOrders(allOrders);
      setUsers(allUsers);
      setDeposits(allDeposits);
      setTickets(allTickets);
      setRefundRequests(allRefunds);
      setPaymentTransactions(allPaymentTransactions);
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      if (raw.includes('Missing or insufficient permissions')) {
        setLoadError(
          'Missing admin permissions for this account. Ask an existing admin to grant admin access in User Management.'
        );
      } else {
        setLoadError(
          raw || 'Unable to load admin records.'
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const pendingOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'Pending').length,
    [orders]
  );

  const pendingPaymentsCount = useMemo(
    () =>
      orders.filter((o) => isManualPaymentOrder(o) && o.status === 'Pending')
        .length + deposits.filter((d) => d.status === 'Pending').length,
    [orders, deposits]
  );

  const openTicketsCount = useMemo(
    () => tickets.filter((t) => t.status !== 'Resolved').length,
    [tickets]
  );

  const pendingRefundsCount = useMemo(
    () => refundRequests.filter((r) => r.status === 'Pending').length,
    [refundRequests]
  );

  const totalPackagesCount = useMemo(
    () => catalogProducts.reduce((sum, p) => sum + p.packages.length, 0),
    [catalogProducts]
  );

  const handleUpdateOrderStatus = async (
    orderId: string,
    nextStatus: OrderStatus
  ) => {
    await updateOrderStatusAdmin(orderId, nextStatus);
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status: nextStatus } : o))
    );
    showToast(`Order status updated to ${nextStatus}.`);
  };

  const handleAdjustWallet = async (
    uid: string,
    mode: 'add' | 'subtract',
    amount: number
  ) => {
    const nextBalance = await adjustUserWalletAdmin(uid, mode, amount);
    setUsers((prev) =>
      prev.map((u) => (u.uid === uid ? { ...u, walletBalance: nextBalance } : u))
    );
    showToast('User wallet balance updated.');
  };

  const handleToggleBan = async (uid: string, nextBanned: boolean) => {
    await toggleUserBanAdmin(uid, nextBanned);
    setUsers((prev) =>
      prev.map((u) => (u.uid === uid ? { ...u, isBanned: nextBanned } : u))
    );
    showToast(nextBanned ? 'User account suspended.' : 'User account restored.');
  };

  const recoveredEmailsByUid = useMemo(
    () => extractUserEmailsFromRecords(orders, deposits, tickets, refundRequests),
    [orders, deposits, tickets, refundRequests]
  );

  const handleFixGoogleEmails = useCallback(async () => {
    const res = await fixLegacyGoogleUserEmailsAdmin(recoveredEmailsByUid);
    if (res.fixedCount > 0) {
      const updatedMap = new Map(res.updatedRecords.map((r) => [r.uid, r.email]));
      setUsers((prev) =>
        prev.map((u) =>
          updatedMap.has(u.uid) ? { ...u, email: updatedMap.get(u.uid)! } : u
        )
      );
    }
    return res.fixedCount;
  }, [recoveredEmailsByUid]);

  const handleFixFeedNames = useCallback(async () => {
    const res = await backfillRecentFeedCustomerAliasesAdmin();
    if (res.fixedCount > 0) {
      showToast(`Updated ${res.fixedCount} recent feed name(s).`);
    } else if (res.brokenCount === 0) {
      showToast('All recent feed names are already up to date.');
    } else {
      showToast(`Checked ${res.brokenCount} feed item(s); no better names found in orders or profiles.`);
    }
    return res.fixedCount;
  }, [showToast]);

  const handleRevealCredential = useCallback(
    async (orderId: string, fieldLabel: string, action: 'reveal' | 'copy') => {
      const res = await revealOrderCredentialAdmin(orderId, fieldLabel, action);
      if (action === 'copy') {
        showToast(`Copied "${fieldLabel}" (audit logged).`);
      }
      return res.value;
    },
    [showToast]
  );

  const loadAuditLogs = useCallback(async () => {
    setAuditLogsLoading(true);
    try {
      const items = await fetchAdminAuditLogsAdmin(150);
      setAuditLogs(items);
      setAuditLogsLoaded(true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load audit logs.');
    } finally {
      setAuditLogsLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (section === 'audit-logs' && !auditLogsLoaded && !auditLogsLoading) {
      void loadAuditLogs();
    }
  }, [section, auditLogsLoaded, auditLogsLoading, loadAuditLogs]);

  const handleCopyOrderDetails = useCallback(
    async (order: OrderRecord) => {
      let decryptedValues: Record<string, string> | undefined;
      let loggedViaApi = false;

      if (order.orderDetailsEncrypted) {
        try {
          const res = await decryptAllOrderCredentialsForCopyAdmin(order.id);
          decryptedValues = res.values;
          loggedViaApi = true;
        } catch {
          // Fall back gracefully to masked values if key isn't available or already purged
          decryptedValues = undefined;
        }
      }

      const formatted = formatOrderDetailsForClipboard({
        order,
        paymentMethods,
        decryptedValues,
        maskUnavailableSecrets: true,
        unavailableSecretText: '[Unavailable]',
      });

      await navigator.clipboard.writeText(formatted);

      if (!loggedViaApi) {
        void logAdminAuditActionAdmin({
          action: 'COPY_ORDER_DETAILS',
          orderId: order.id,
          orderNumber: order.orderNumber || order.id,
          fieldLabel: 'all_details',
        })
          .then(() => {
            if (auditLogsLoaded) void loadAuditLogs();
          })
          .catch((err) => logError('admin audit log', err));
      } else if (auditLogsLoaded) {
        void loadAuditLogs();
      }

      showToast('Order details copied');
    },
    [paymentMethods, showToast, auditLogsLoaded, loadAuditLogs]
  );

  const handleCopyCredentials = useCallback(
    async (order: OrderRecord, cachedSecrets?: Record<string, string>) => {
      const prefix = `${order.id}::`;
      const resolvedValues: Record<string, string> = {};
      if (cachedSecrets) {
        for (const [key, value] of Object.entries(cachedSecrets)) {
          if (key.startsWith(prefix)) {
            resolvedValues[key.slice(prefix.length)] = value;
          } else {
            resolvedValues[key] = value;
          }
        }
      }

      const requiredEncryptedKeys: string[] = [];
      if (order.orderDetailsEncrypted && order.orderDetails) {
        for (const [label, rawVal] of Object.entries(order.orderDetails)) {
          const val = String(rawVal ?? '').trim();
          if (val === PURGED_DETAIL_PLACEHOLDER) continue;
          if (val === ENCRYPTED_DETAIL_PLACEHOLDER || isSensitiveOrderDetailKey(label)) {
            requiredEncryptedKeys.push(label);
          }
        }
      }

      let loggedViaApi = false;
      const hasAllRequiredValues =
        requiredEncryptedKeys.length === 0 ||
        requiredEncryptedKeys.every((label) => label in resolvedValues);
      const needsServerDecrypt =
        Boolean(order.orderDetailsEncrypted) && !hasAllRequiredValues;

      if (needsServerDecrypt) {
        try {
          const res = await decryptAllOrderCredentialsForCopyAdmin(order.id);
          Object.assign(resolvedValues, res.values);
          loggedViaApi = true;
        } catch {
          // Leave unavailable so formatter emits [Unavailable]
        }
      }

      const formatted = formatOrderCredentialsForClipboard({
        order,
        decryptedValues: resolvedValues,
        hasRevealHandler: true,
      });

      await navigator.clipboard.writeText(formatted);

      if (!loggedViaApi) {
        void logAdminAuditActionAdmin({
          action: 'COPY_ORDER_DETAILS',
          orderId: order.id,
          orderNumber: order.orderNumber || order.id,
          fieldLabel: 'credentials',
        })
          .then(() => {
            if (auditLogsLoaded) void loadAuditLogs();
          })
          .catch((err) => logError('admin audit log', err));
      } else if (auditLogsLoaded) {
        void loadAuditLogs();
      }

      showToast('Details copied');
    },
    [showToast, auditLogsLoaded, loadAuditLogs]
  );

  const handleVerifyDeposit = async (
    deposit: DepositRecord,
    nextStatus: 'Completed' | 'Rejected'
  ) => {
    const res = await verifyDepositAdmin(deposit, nextStatus);
    setDeposits((prev) =>
      prev.map((d) => (d.id === deposit.id ? { ...d, status: nextStatus } : d))
    );
    if (typeof res.nextBalance === 'number') {
      setUsers((prev) =>
        prev.map((u) =>
          u.uid === deposit.userId
            ? { ...u, walletBalance: res.nextBalance! }
            : u
        )
      );
    }
    showToast(`Deposit ${nextStatus.toLowerCase()}.`);
  };

  const handleSaveCatalogProduct = async (product: TopupProduct) => {
    await saveGameRtdb(product, catalogProducts, isCatalogCloudBacked);
    const exists = catalogProducts.some((p) => p.id === product.id);
    const nextCatalog = exists
      ? catalogProducts.map((p) => (p.id === product.id ? product : p))
      : [...catalogProducts, product];
    onCatalogUpdated(nextCatalog, true);
    showToast(`Saved "${product.title}" in catalog.`);
  };

  const handleDeleteCatalogProduct = async (productId: string) => {
    await deleteGameRtdb(productId, catalogProducts, isCatalogCloudBacked);
    onCatalogUpdated(
      catalogProducts.filter((p) => p.id !== productId),
      true
    );
    showToast('Game removed from catalog.');
  };

  const handleSaveGamePackages = async (
    productId: string,
    nextPackages: TopupPackage[]
  ) => {
    await saveGamePackagesRtdb(
      productId,
      nextPackages,
      catalogProducts,
      isCatalogCloudBacked
    );
    const nextCatalog = catalogProducts.map((p) =>
      p.id === productId ? { ...p, packages: nextPackages } : p
    );
    onCatalogUpdated(nextCatalog, true);
  };

  const handleSaveSiteBranding = async (
    siteTitle: string,
    faviconUrl: string,
    logoUrl: string
  ) => {
    await saveSiteBrandingRtdb(siteTitle, faviconUrl, logoUrl, siteSettings);
    onSiteSettingsUpdated({
      ...siteSettings,
      siteTitle,
      faviconUrl,
      logoUrl,
    });
  };

  const handleSaveBanners = async (nextBanners: HeroSlide[]) => {
    await saveBannersRtdb(nextBanners, siteSettings);
    onSiteSettingsUpdated({
      ...siteSettings,
      banners: nextBanners,
    });
  };

  const handleSaveCategories = async (nextCategories: StoreCategory[]) => {
    await saveCategoriesRtdb(nextCategories);
    if (nextCategories.length > 0) {
      onCategoriesUpdated(nextCategories, true);
    }
  };

  const handleSaveNoticeBar = async (isEnabled: boolean, text: string) => {
    const nextNoticeBar = { isEnabled, text };
    await saveNoticeBarRtdb(nextNoticeBar);
    onSiteSettingsUpdated({
      ...siteSettings,
      noticeBar: nextNoticeBar,
    });
  };

  const handleSavePopup = async (nextPopup: PopupSettings) => {
    await savePopupSettingsRtdb(nextPopup);
    onSiteSettingsUpdated({
      ...siteSettings,
      popup: nextPopup,
    });
  };

  const handleSaveFooter = async (nextFooter: FooterSettings) => {
    await saveFooterSettingsRtdb(nextFooter);
    onSiteSettingsUpdated({
      ...siteSettings,
      footer: nextFooter,
    });
  };

  const handleSaveSupport = async (nextSupport: SupportSettings) => {
    await saveSupportSettingsRtdb(nextSupport);
    onSiteSettingsUpdated({
      ...siteSettings,
      support: nextSupport,
    });
  };

  const handleSavePolicies = async (nextPolicies: PolicyPagesSettings) => {
    await savePoliciesSettingsRtdb(nextPolicies);
    onSiteSettingsUpdated({
      ...siteSettings,
      policies: nextPolicies,
    });
  };

  const handleSaveGameDescription = async (
    nextGameDescription: GameDescriptionSettings
  ) => {
    await saveGameDescriptionRtdb(nextGameDescription);
    onSiteSettingsUpdated({
      ...siteSettings,
      gameDescription: nextGameDescription,
    });
  };

  const handleSaveThemeColor = async (nextThemeColor: string) => {
    await saveThemeColorRtdb(nextThemeColor);
    onSiteSettingsUpdated({
      ...siteSettings,
      themeColor: nextThemeColor,
    });
  };

  const handleSaveGlassEffect = async (nextGlassEffect: GlassEffectSettings) => {
    await saveGlassEffectRtdb(nextGlassEffect);
    onSiteSettingsUpdated({
      ...siteSettings,
      glassEffect: nextGlassEffect,
    });
  };

  const handleSaveSeoSettings = async (nextSeo: SeoSettings) => {
    await saveSeoSettingsRtdb(nextSeo);
    onSiteSettingsUpdated({
      ...siteSettings,
      seo: nextSeo,
    });
  };

  const handleSavePaymentGateways = async (
    nextGateways: AutomatedGatewaySettings
  ) => {
    await savePaymentGatewaysRtdb(nextGateways);
    onSiteSettingsUpdated({
      ...siteSettings,
      paymentGateways: nextGateways,
    });
  };

  const handleSavePaymentMethods = async (nextMethods: PaymentMethodConfig[]) => {
    await savePaymentMethodsRtdb(nextMethods);
    onPaymentMethodsUpdated(nextMethods);
  };

  const handleSaveGeneral = async (nextGeneral: GeneralSettings) => {
    await saveGeneralSettingsRtdb(nextGeneral);
    onSiteSettingsUpdated({
      ...siteSettings,
      general: nextGeneral,
    });
  };

  const activeMaintenance: MaintenanceSettings =
    maintenanceSettings ??
    siteSettings.maintenance ??
    DEFAULT_MAINTENANCE_SETTINGS;

  const handleSaveMaintenance = async (
    nextMaintenance: MaintenanceSettings
  ) => {
    await saveMaintenanceSettingsRtdb(nextMaintenance);
    onMaintenanceUpdated?.(nextMaintenance);
    onSiteSettingsUpdated({
      ...siteSettings,
      maintenance: nextMaintenance,
    });
  };

  const handleQuickDisableMaintenance = async () => {
    setDisablingMaintenance(true);
    try {
      await handleSaveMaintenance({
        ...activeMaintenance,
        enabled: false,
      });
      showToast('Maintenance Mode turned OFF.');
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'Unable to turn off Maintenance Mode.'
      );
    } finally {
      setDisablingMaintenance(false);
    }
  };

  const handleDeleteBanner = async (
    banner: HeroSlide,
    remaining: HeroSlide[]
  ) => {
    await deleteBannerFromDbAndStorage(banner, remaining, siteSettings);
    onSiteSettingsUpdated({
      ...siteSettings,
      banners: remaining,
    });
  };


  const handleReplyTicket = async (
    ticketId: string,
    status: TicketStatus,
    adminReply: string
  ) => {
    await replyToTicketAdmin(ticketId, status, adminReply);
    setTickets((prev) =>
      prev.map((t) =>
        t.id === ticketId
          ? { ...t, status, adminReply, repliedAtMs: Date.now() }
          : t
      )
    );
  };

  const handleProcessRefund = async (
    refund: RefundRequest,
    nextStatus: 'Approved' | 'Rejected',
    adminNote = ''
  ) => {
    const res = await processRefundRequestAdmin(refund, nextStatus, adminNote);
    const cleanNote = adminNote.trim().slice(0, 500) || undefined;
    const resolvedAtMs = Date.now();

    setRefundRequests((prev) =>
      prev.map((r) =>
        r.id === refund.id
          ? {
              ...r,
              status: nextStatus,
              adminNote: cleanNote ?? r.adminNote,
              resolvedAtMs,
            }
          : r
      )
    );

    if (typeof res.nextBalance === 'number') {
      setUsers((prev) =>
        prev.map((u) =>
          u.uid === refund.userId
            ? { ...u, walletBalance: res.nextBalance! }
            : u
        )
      );
    }

    if (res.orderUpdated) {
      setOrders((prev) =>
        prev.map((o) =>
          o.id === refund.orderId ? { ...o, status: 'Cancelled' } : o
        )
      );
    }

    onRefundProcessed?.(refund, nextStatus, res.nextBalance, res.orderUpdated);
    showToast(`Refund request ${nextStatus.toLowerCase()}.`);
  };

  const operationsNav: NavItem[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    {
      id: 'orders',
      label: 'Orders',
      icon: ShoppingBag,
      count: pendingOrdersCount > 0 ? pendingOrdersCount : undefined,
    },
    {
      id: 'coupons',
      label: 'Coupon Management',
      icon: TicketPercent,
      count: coupons.length > 0 ? coupons.length : undefined,
    },
    { id: 'catalog', label: 'Games & Packs', icon: Gamepad2 },
    {
      id: 'packages',
      label: 'Package Management',
      icon: Package,
      count: totalPackagesCount > 0 ? totalPackagesCount : undefined,
    },
    { id: 'users', label: 'Users', icon: Users },
    {
      id: 'payments',
      label: 'Payments',
      icon: CreditCard,
      count: pendingPaymentsCount > 0 ? pendingPaymentsCount : undefined,
    },
    {
      id: 'payment-transactions',
      label: 'Payment Transactions',
      icon: Receipt,
      count: paymentTransactions.length > 0 ? paymentTransactions.length : undefined,
    },
    {
      id: 'refunds',
      label: 'Refunds',
      icon: RotateCcw,
      count: pendingRefundsCount > 0 ? pendingRefundsCount : undefined,
    },
  ];

  const cmsNav: NavItem[] = [
    { id: 'general', label: 'Site Settings', icon: Sliders },
    {
      id: 'categories',
      label: 'Category Management',
      icon: Tags,
      count: categories.length > 0 ? categories.length : undefined,
    },
    { id: 'notice', label: 'Notice Bar', icon: Megaphone },
    { id: 'branding', label: 'Logo & Favicon', icon: Globe },
    {
      id: 'banners',
      label: 'Banner / Slider',
      icon: ImageIcon,
      count: siteSettings.banners.length > 0 ? siteSettings.banners.length : undefined,
    },
    { id: 'popup', label: 'Popup Management', icon: BellRing },
    { id: 'gateway', label: 'Payment Gateway Settings', icon: SlidersHorizontal },
    {
      id: 'deposit-methods',
      label: 'Wallet Deposit Methods',
      icon: Wallet,
      count: depositMethods.length > 0 ? depositMethods.length : undefined,
    },
    {
      id: 'policies',
      label: 'Policy Pages',
      icon: FileText,
    },
    {
      id: 'support-footer',
      label: 'Support & Footer',
      icon: Headphones,
      count: openTicketsCount > 0 ? openTicketsCount : undefined,
    },
  ];

  const systemNav: NavItem[] = [
    { id: 'audit-logs', label: 'Audit Logs', icon: ShieldCheck },
    { id: 'danger', label: 'Danger Zone', icon: Flame },
  ];

  const allNavItems = [...operationsNav, ...cmsNav, ...systemNav];

  return (
    <div className="space-y-6">
      {/* Floating Success Toast */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 max-w-sm bg-[var(--card-bg-dark)] border border-[var(--primary-border)]/60 glass-modal-dark text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-3 duration-200"
        >
          <CheckCircle2
            className="w-4 h-4 text-emerald-400 shrink-0"
            aria-hidden="true"
          />
          <span className="text-xs font-semibold leading-snug flex-1">
            {toastMsg}
          </span>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            aria-label="Dismiss notification"
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* CMS Header Bar */}
      <div className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark text-white rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToStore}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Storefront</span>
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--primary-accent-light)]">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Admin Control Center</span>
            </div>
            <p className="font-display text-base sm:text-lg font-bold truncate">
              {currentAdminEmail}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadAdminData()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] disabled:opacity-60 text-white text-xs font-semibold rounded-lg cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>{loading ? 'Syncing...' : 'Refresh Data'}</span>
        </button>
      </div>

      {/* Maintenance Mode Active Indicator Banner */}
      <MaintenanceStatusBanner
        enabled={activeMaintenance.enabled}
        disabling={disablingMaintenance}
        onQuickDisable={() => void handleQuickDisableMaintenance()}
      />

      {/* Mobile Nav */}
      <nav
        aria-label="Admin sections mobile"
        className="lg:hidden grid grid-cols-2 sm:grid-cols-3 gap-2"
      >
        {allNavItems.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          const isDanger = item.id === 'danger';
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => selectSection(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                active
                  ? isDanger
                    ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                    : 'bg-[var(--primary-color)] text-white border-[var(--primary-color)] shadow-xs'
                  : isDanger
                    ? 'bg-[var(--card-bg-dark)] text-rose-300 border-rose-900/50 hover:bg-rose-950/40'
                    : 'bg-[var(--card-bg-dark)] text-slate-200 border-[var(--card-border-dark)] hover:bg-slate-800'
              }`}
            >
              <span className="flex items-center gap-1.5 truncate">
                <Icon className={`w-4 h-4 shrink-0 ${isDanger && !active ? 'text-rose-400' : ''}`} aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.count !== undefined && (
                <span className="font-mono-tabular text-[11px] font-bold opacity-90">
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {loadError && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800 flex flex-wrap items-center justify-between gap-3"
        >
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => void loadAdminData()}
            className="px-3 py-1.5 bg-rose-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Desktop Dark Gaming Sidebar */}
        <aside className="hidden lg:block lg:col-span-3 lg:sticky lg:top-24 bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-3.5 text-slate-200 shadow-sm">
          <nav aria-label="Admin panel navigation" className="space-y-5">
            <div>
              <p className="px-3 mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                Store Operations
              </p>
              <div className="space-y-1">
                {operationsNav.map((item) => {
                  const Icon = item.icon;
                  const active = section === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => selectSection(item.id)}
                      aria-current={active ? 'page' : undefined}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--primary-color)] text-white shadow-xs'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.count !== undefined && (
                        <span
                          className={`font-mono-tabular text-[11px] font-bold px-1.5 py-0.5 rounded-md ${
                            active
                              ? 'bg-[var(--primary-color)] text-white'
                              : 'bg-slate-800 text-[var(--primary-accent-light)]'
                          }`}
                        >
                          {item.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-[var(--card-border-dark)] pt-4">
              <p className="px-3 mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                CMS &amp; Site Controls
              </p>
              <div className="space-y-1">
                {cmsNav.map((item) => {
                  const Icon = item.icon;
                  const active = section === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => selectSection(item.id)}
                      aria-current={active ? 'page' : undefined}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--primary-color)] text-white shadow-xs'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.count !== undefined && (
                        <span
                          className={`font-mono-tabular text-[11px] font-bold px-1.5 py-0.5 rounded-md ${
                            active
                              ? 'bg-[var(--primary-color)] text-white'
                              : 'bg-slate-800 text-[var(--primary-accent-light)]'
                          }`}
                        >
                          {item.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-[var(--card-border-dark)] pt-4">
              <p className="px-3 mb-2 text-[10px] font-bold uppercase tracking-widest text-rose-400">
                System &amp; Reset
              </p>
              <div className="space-y-1">
                {systemNav.map((item) => {
                  const Icon = item.icon;
                  const active = section === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => selectSection(item.id)}
                      aria-current={active ? 'page' : undefined}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-rose-600 text-white shadow-xs'
                          : 'text-rose-300/80 hover:bg-rose-950/40 hover:text-rose-200'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <Icon className="w-4 h-4 shrink-0 text-rose-400" aria-hidden="true" />
                        <span className="truncate">{item.label}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </nav>
        </aside>

        {/* Active Section */}
        <div className="lg:col-span-9 min-w-0">
          {section === 'orders' ? (
            <AdminOrdersSection
              orders={orders}
              catalogProducts={catalogProducts}
              refundRequests={refundRequests}
              paymentMethods={paymentMethods}
              loading={loading}
              onUpdateStatus={handleUpdateOrderStatus}
              onFixFeedNames={handleFixFeedNames}
              onRevealCredential={handleRevealCredential}
              onCopyOrderDetails={handleCopyOrderDetails}
              onCopyCredentials={handleCopyCredentials}
            />
          ) : loading && orders.length === 0 && users.length === 0 ? (
            <AdminSectionLoadingSkeleton />
          ) : (
            <>
              {section === 'overview' && (
                <AdminOverviewSection
                  orders={orders}
                  deposits={deposits}
                  users={users}
                  tickets={tickets}
                  refundRequests={refundRequests}
                  onNavigateSection={selectSection}
                />
              )}
              {section === 'coupons' && (
                <AdminCouponsSection
                  coupons={coupons}
                  loading={couponsLoading}
                  onCouponSaved={(saved, isEdit) => {
                    if (!onCouponsUpdated) return;
                    const next = isEdit
                      ? coupons.map((c) => (c.id === saved.id ? saved : c))
                      : [saved, ...coupons];
                    onCouponsUpdated(next);
                  }}
                  onCouponDeleted={(couponId) => {
                    onCouponsUpdated?.(coupons.filter((c) => c.id !== couponId));
                  }}
                  onCouponToggled={(couponId, active) => {
                    onCouponsUpdated?.(
                      coupons.map((c) => (c.id === couponId ? { ...c, active } : c))
                    );
                  }}
                  onNotifyToast={showToast}
                />
              )}
              {section === 'catalog' && (
                <AdminCatalogSection
                  products={catalogProducts}
                  categories={categories}
                  isCloudBacked={isCatalogCloudBacked}
                  onSaveProduct={handleSaveCatalogProduct}
                  onDeleteProduct={handleDeleteCatalogProduct}
                  onManagePackages={(productId) => {
                    setSelectedPackageGameId(productId);
                    selectSection('packages');
                  }}
                />
              )}
              {section === 'packages' && (
                <AdminPackagesSection
                  products={catalogProducts}
                  selectedGameId={selectedPackageGameId}
                  onSelectGameId={setSelectedPackageGameId}
                  isCloudBacked={isCatalogCloudBacked}
                  onSaveGamePackages={handleSaveGamePackages}
                  onNotifyToast={showToast}
                />
              )}
              {section === 'users' && (
                <AdminUsersSection
                  users={users}
                  recoveredEmailsByUid={recoveredEmailsByUid}
                  currentAdminUid={currentAdminUid}
                  onAdjustWallet={handleAdjustWallet}
                  onToggleBan={handleToggleBan}
                  onFixGoogleEmails={handleFixGoogleEmails}
                />
              )}
              {section === 'payments' && (
                <AdminPaymentsSection
                  orders={orders}
                  deposits={deposits}
                  paymentMethods={paymentMethods}
                  loading={loading}
                  onApproveOrderPayment={(id) =>
                    handleUpdateOrderStatus(id, 'Paid')
                  }
                  onRejectOrderPayment={(id) =>
                    handleUpdateOrderStatus(id, 'Cancelled')
                  }
                  onVerifyDeposit={handleVerifyDeposit}
                  onNotifyToast={showToast}
                />
              )}
              {section === 'payment-transactions' && (
                <AdminPaymentTransactionsSection
                  transactions={paymentTransactions}
                  loading={loading}
                  onRefresh={() => void loadAdminData()}
                />
              )}
              {section === 'refunds' && (
                <AdminRefundsSection
                  refunds={refundRequests}
                  onProcessRefund={handleProcessRefund}
                />
              )}
              {section === 'notice' && (
                <AdminNoticeBarSection
                  noticeBar={siteSettings.noticeBar}
                  onSaveNoticeBar={handleSaveNoticeBar}
                  onNotifyToast={showToast}
                />
              )}
              {section === 'branding' && (
                <AdminBrandingSection
                  siteSettings={siteSettings}
                  onSaveSiteBranding={handleSaveSiteBranding}
                  onNotifyToast={showToast}
                />
              )}
              {section === 'banners' && (
                <section
                  aria-label="Banner and Slider Management"
                  className="space-y-6"
                >
                  <div>
                    <h1 className="font-display text-2xl font-bold text-slate-900">
                      Banner &amp; Slider Management
                    </h1>
                    <p className="mt-0.5 text-sm text-slate-600">
                      Upload, preview, reorder, and delete homepage hero slider banners via Cloudinary CDN.
                    </p>
                  </div>
                  <AdminBannerManager
                    banners={siteSettings.banners}
                    onSaveBanners={handleSaveBanners}
                    onDeleteBanner={handleDeleteBanner}
                    onNotifyToast={showToast}
                  />
                </section>
              )}
              {section === 'categories' && (
                <AdminCategoriesSection
                  categories={categories}
                  products={catalogProducts}
                  isCategoriesDbBacked={isCategoriesDbBacked}
                  onSaveCategories={handleSaveCategories}
                  onNotifyToast={showToast}
                />
              )}
              {section === 'popup' && (
                <AdminPopupSection
                  popup={siteSettings.popup}
                  onSavePopup={handleSavePopup}
                  onNotifyToast={showToast}
                />
              )}
              {section === 'gateway' && (
                <AdminPaymentGatewaySection
                  paymentMethods={paymentMethods}
                  paymentGateways={siteSettings.paymentGateways}
                  brandLogoUrl={siteSettings.logoUrl || siteSettings.faviconUrl}
                  onSavePaymentMethods={handleSavePaymentMethods}
                  onSavePaymentGateways={handleSavePaymentGateways}
                  onNotifyToast={showToast}
                />
              )}
              {section === 'deposit-methods' && (
                <AdminDepositMethodsSection
                  depositMethods={depositMethods}
                  brandLogoUrl={siteSettings.logoUrl || siteSettings.faviconUrl}
                  onSaveDepositMethods={onSaveDepositMethods ?? (async () => {})}
                  onNotifyToast={showToast}
                />
              )}
              {section === 'policies' && (
                <AdminPoliciesSection
                  policies={siteSettings.policies}
                  onSavePolicies={handleSavePolicies}
                  onNotifyToast={showToast}
                />
              )}
              {section === 'support-footer' && (
                <AdminSupportFooterSection
                  footer={siteSettings.footer}
                  support={siteSettings.support}
                  tickets={tickets}
                  onSaveFooter={handleSaveFooter}
                  onSaveSupport={handleSaveSupport}
                  onReplyTicket={handleReplyTicket}
                  onNotifyToast={showToast}
                />
              )}
              {section === 'general' && (
                <AdminGeneralSettingsSection
                  general={siteSettings.general}
                  maintenance={activeMaintenance}
                  policies={siteSettings.policies}
                  gameDescription={siteSettings.gameDescription}
                  themeColor={siteSettings.themeColor}
                  glassEffect={siteSettings.glassEffect}
                  seoSettings={siteSettings.seo}
                  products={catalogProducts}
                  onSaveGeneral={handleSaveGeneral}
                  onSaveMaintenance={handleSaveMaintenance}
                  onSavePolicies={handleSavePolicies}
                  onSaveGameDescription={handleSaveGameDescription}
                  onSaveThemeColor={handleSaveThemeColor}
                  onSaveGlassEffect={handleSaveGlassEffect}
                  onSaveSeoSettings={handleSaveSeoSettings}
                  onNotifyToast={showToast}
                />
              )}
              {section === 'audit-logs' && (
                <AdminAuditLogsSection
                  logs={auditLogs}
                  loading={auditLogsLoading}
                  onRefresh={() => void loadAuditLogs()}
                />
              )}
              {section === 'danger' && (
                <AdminDangerZoneSection
                  currentAdminUid={currentAdminUid}
                  ordersCount={orders.length}
                  depositsCount={deposits.length}
                  ticketsCount={tickets.length}
                  refundRequestsCount={refundRequests.length}
                  onDataCleared={(summary) => {
                    setOrders([]);
                    setDeposits([]);
                    setTickets([]);
                    setRefundRequests([]);
                    showToast(formatClearDataSummary(summary));
                  }}
                  onFullResetCompleted={(summary) => {
                    clearAllStorefrontCaches();
                    setOrders([]);
                    setDeposits([]);
                    setTickets([]);
                    setRefundRequests([]);
                    setUsers((prev) => prev.filter((u) => u.uid === currentAdminUid));
                    showToast(formatResetSummary(summary));
                    void loadAdminData();
                  }}
                  onNotifyToast={showToast}
                />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
