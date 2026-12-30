export type CategoryId = string;

export interface StoreCategory {
  id: string;
  name: string;
  slug: string;
  sectionTitle?: string;
  icon?: string;
  order: number;
  isActive: boolean;
}

export type InputKind = 'uid' | 'uid_zone' | 'phone' | 'email';

export type PaymentMethodId =
  | 'wallet'
  | 'emonpay'
  | 'moynapay'
  | 'bkash'
  | 'bkash-personal'
  | 'bkash-merchant'
  | 'nagad'
  | 'nagad-personal'
  | 'nagad-merchant'
  | 'rocket'
  | 'upay'
  | 'bangla_qr'
  | 'bank_transfer'
  | (string & {});

export type OrderStatus =
  | 'Completed'
  | 'Processing'
  | 'Paid'
  | 'Pending'
  | 'Failed'
  | 'Cancelled';

export type EffectiveOrderStatus = OrderStatus | 'Refunded';

export type OrderStatusFilter = 'all' | EffectiveOrderStatus;

export type OrderDateRangePreset = 'all' | 'today' | 'last7' | 'month' | 'custom';

export type OrderSortOption = 'newest' | 'oldest' | 'highest_amount';

export interface AdminOrderFilterCriteria {
  status: OrderStatusFilter;
  productId: string;
  datePreset: OrderDateRangePreset;
  customStartDate: string;
  customEndDate: string;
  paymentMethod: 'all' | PaymentMethodId;
  searchQuery: string;
  sortBy: OrderSortOption;
}

export type DepositStatus = 'Completed' | 'Pending' | 'Rejected';

export type UserRole = 'user' | 'admin';

export interface TopupPackage {
  id: string;
  label: string;
  priceBdt: number;
  unitAmount?: string;
  bonus?: string;
  popular?: boolean;
  isActive?: boolean;
  inStock?: boolean;
  imageUrl?: string;
  order?: number;
}

export type GameBadgeType = 'none' | 'hot' | 'new';

export type CustomFieldType = 'text' | 'number' | 'password' | 'radio';

export interface CustomInputField {
  id: string;
  label: string;
  type: CustomFieldType;
  required: boolean;
  optionsString?: string; // Comma separated for radio (e.g. "Facebook, EA Account")
}

export interface AccountOptionSubField {
  id: string;
  label: string;
  type: CustomFieldType;
  required: boolean;
}

export interface AccountOptionChoice {
  id: string;
  label: string;
  fields: AccountOptionSubField[];
}

export interface AccountOptionGroup {
  enabled: boolean;
  groupLabel: string;
  choices: AccountOptionChoice[];
}

export interface TopupProduct {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  category: CategoryId;
  categoryLabel: string;
  deliverySpeed: string;
  inputKind: InputKind;
  inputLabel: string;
  inputPlaceholder: string;
  secondaryInputLabel?: string;
  secondaryInputPlaceholder?: string;
  inputFields?: CustomInputField[];
  accountOptions?: AccountOptionGroup;
  imageUrl?: string;
  accentFrom: string;
  accentTo: string;
  iconKey:
    | 'diamond'
    | 'uc'
    | 'shield'
    | 'gamepad'
    | 'voucher'
    | 'crown'
    | 'sparkles'
    | 'mobile'
    | 'social'
    | 'app';
  badge?: GameBadgeType;
  isActive?: boolean;
  sortOrder?: number;
  description?: string;
  instructions: string[];
  packages: TopupPackage[];
}

export interface HeroSlide {
  id: string;
  imageUrl: string;
  redirectLink?: string;
  storagePath?: string;
  order?: number;
  createdAtMs?: number;
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  ctaLabel?: string;
  targetProductId?: string;
}

export interface NoticeBarSettings {
  isEnabled: boolean;
  text: string;
}

export interface PopupSettings {
  isEnabled: boolean;
  title: string;
  message: string;
  imageUrl?: string;
  ctaLabel?: string;
  ctaLink?: string;
}

export interface FooterLink {
  id: string;
  label: string;
  target: string;
}

export interface FooterSettings {
  siteDescription: string;
  banglaNote: string;
  popularLinks: FooterLink[];
  supportLinks: FooterLink[];
  helplineNumber: string;
  helplineTime: string;
  copyrightText: string;
}

export interface SupportSettings {
  whatsappNumber: string;
  whatsappHours: string;
  telegramUrl: string;
  supportEmail: string;
  ticketCategories: string[];
  ticketsEnabled: boolean;
}

export interface AutomatedGatewaySettings {
  emonpayEnabled: boolean;
  sslcommerzEnabled: boolean;
  sslcommerzSandbox: boolean;
  sslcommerzStoreId: string;
  sslcommerzConfigured: boolean;
  bkashApiEnabled: boolean;
  bkashUsername: string;
  bkashConfigured: boolean;
  nagadApiEnabled: boolean;
  nagadMerchantId: string;
  nagadConfigured: boolean;
  gatewayNotice: string;
}

export interface PaymentGatewaySecrets {
  sslcommerzStorePassword: string;
  bkashAppKey: string;
  bkashAppSecret: string;
  nagadPublicKey: string;
  nagadPrivateKey: string;
}

export interface GeneralSettings {
  heroTitle: string;
  heroSubtitle: string;
  heroCtaLabel: string;
  checkoutInstructions: string;
  orderSuccessMessage: string;
  orderErrorMessage: string;
  facebookUrl: string;
  whatsappNumber: string;
  telegramUrl: string;
  minOrderAmountBdt: number;
  minWalletDepositBdt: number;
  showGameBadges: boolean;
  gameBadges: Record<string, GameBadgeType>;
}

export interface MaintenanceSettings {
  enabled: boolean;
  message: string;
  estimatedReturn?: string;
}

export type PolicyKey = 'terms' | 'refund' | 'privacy' | 'about';

export interface PolicyPagesSettings {
  terms: string;
  refund: string;
  privacy: string;
  about: string;
}

export interface GameDescriptionSettings {
  content: string;
  warningNote?: string;
  updatedAtMs?: number;
}

export interface SeoSettings {
  metaTitle: string;
  metaDescription: string;
  updatedAtMs?: number;
}

export type GlassIntensity = 'light' | 'medium' | 'strong';

export interface GlassEffectSettings {
  enabled: boolean;
  intensity: GlassIntensity;
}

export interface SiteSettings {
  siteTitle: string;
  logoUrl: string;
  faviconUrl: string;
  banners: HeroSlide[];
  noticeBar?: NoticeBarSettings;
  popup?: PopupSettings;
  footer?: FooterSettings;
  support?: SupportSettings;
  paymentGateways?: AutomatedGatewaySettings;
  general?: GeneralSettings;
  maintenance?: MaintenanceSettings;
  policies?: PolicyPagesSettings;
  gameDescription?: GameDescriptionSettings;
  themeColor?: string;
  glassEffect?: GlassEffectSettings;
  seo?: SeoSettings;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  userId: string;
  userEmail?: string;
  customerName: string;
  productId: string;
  productTitle: string;
  packageId: string;
  packageLabel: string;
  amountBdt: number;
  playerUid: string;
  zoneId: string;
  inputFields?: CustomInputField[];
  orderDetails?: Record<string, string>;
  orderDetailsEncrypted?: string;
  orderDetailsPurgedAtMs?: number;
  orderDetailsPurgeNote?: string;
  couponCode?: string;
  discountBdt?: number;
  billingEmail?: string;
  billingPhone?: string;
  billingAddress?: string;
  paymentMethod: PaymentMethodId;
  senderNumber: string;
  trxId: string;
  paymentTxnId?: string;
  paidAmount?: number;
  paidAtMs?: number;
  status: OrderStatus;
  createdAtMs: number;
}

export interface PaymentTransactionRecord {
  id: string;
  type?: 'order' | 'deposit';
  orderId: string;
  orderIds?: string[];
  orderNumber: string;
  userId: string;
  userEmail?: string;
  customerEmail?: string;
  customerName: string;
  gateway: string;
  paymentMethod: PaymentMethodId;
  amountBdt: number;
  paidAmount?: number;
  currency?: string;
  txnId?: string;
  paymentTxnId?: string;
  status: OrderStatus;
  gatewayStatus?: string;
  processed?: boolean;
  failureReason?: string;
  createdAtMs: number;
  paidAtMs?: number;
  updatedAtMs?: number;
}

export type CouponDiscountType = 'percent' | 'fixed';

export interface CouponDefinition {
  code: string;
  label: string;
  description: string;
  type: CouponDiscountType;
  value: number;
  minSubtotalBdt: number;
  maxDiscountBdt?: number;
}

export interface CouponRecord {
  id: string;
  code: string;
  type: CouponDiscountType;
  value: number;
  minOrderAmount: number;
  maxDiscount?: number;
  expiryDate?: string;
  usageLimit?: number;
  perUserLimit: number;
  usedCount: number;
  active: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface CouponUsageRecord {
  id: string;
  couponId: string;
  couponCode: string;
  userId: string;
  orderId: string;
  orderNumber: string;
  discountBdt: number;
  createdAtMs: number;
}

export interface CartItem {
  id: string;
  productId: string;
  productTitle: string;
  categoryLabel: string;
  deliverySpeed: string;
  imageUrl?: string;
  accentFrom: string;
  accentTo: string;
  iconKey: TopupProduct['iconKey'];
  packageId: string;
  packageLabel: string;
  unitPriceBdt: number;
  quantity: number;
  playerUid: string;
  zoneId: string;
  customerName?: string;
  orderDetails?: Record<string, string>;
  addedAtMs: number;
}

export interface CartState {
  items: CartItem[];
  couponCode: string;
  updatedAtMs: number;
}

export interface CartTotals {
  itemCount: number;
  distinctCount: number;
  subtotalBdt: number;
  discountBdt: number;
  totalBdt: number;
  appliedCoupon: CouponDefinition | CouponRecord | null;
  couponError?: string;
}

export interface DepositRecord {
  id: string;
  depositNumber: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  method: Exclude<PaymentMethodId, 'wallet'>;
  amountBdt: number;
  senderNumber: string;
  trxId: string;
  status: DepositStatus;
  createdAtMs: number;
  updatedAtMs?: number;
}

export interface FeedItem {
  id: string;
  orderId?: string;
  orderNumber?: string;
  customerAlias: string;
  productTitle: string;
  packageLabel: string;
  amountBdt: number;
  status: OrderStatus;
  createdAtMs: number;
}

export type SignInMethod = 'google' | 'password';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  signInMethod?: SignInMethod;
  phone?: string;
  address?: string;
  defaultFreeFireUid?: string;
  defaultPubgUid?: string;
  role?: UserRole;
  isBanned?: boolean;
  walletBalance: number;
  createdAtMs?: number;
}

export type TicketCategory = string;

export type TicketStatus = 'Open' | 'In Review' | 'Resolved';

export type RefundStatus = 'Pending' | 'Approved' | 'Rejected';

export interface RefundRequest {
  id: string;
  requestNumber: string;
  orderId: string;
  orderNumber: string;
  userId: string;
  userEmail?: string;
  customerName: string;
  productTitle: string;
  packageLabel: string;
  amountBdt: number;
  reason: string;
  status: RefundStatus;
  adminNote?: string;
  resolvedAtMs?: number;
  createdAtMs: number;
}

export interface SupportTicket {
  id: string;
  ticketNumber: string;
  userId: string;
  userName: string;
  userEmail: string;
  category: TicketCategory;
  orderNumber: string;
  subject: string;
  message: string;
  status: TicketStatus;
  adminReply?: string;
  repliedAtMs?: number;
  createdAtMs: number;
}

export interface WalletTransaction {
  id: string;
  type: 'credit' | 'debit';
  title: string;
  subtitle: string;
  referenceNumber: string;
  method: string;
  amountBdt: number;
  status: string;
  createdAtMs: number;
}

export type PaymentGatewayType = 'mfs' | 'bank' | 'qr' | 'wallet';

export interface PaymentMethodConfig {
  id: string;
  name: string;
  type: PaymentGatewayType;
  logoUrl: string;
  qrImageUrl?: string;
  number: string;
  accountName: string;
  instructions: string;
  shortDescription: string;
  active: boolean;
  order: number;
}

export interface DepositMethodConfig {
  id: string;
  name: string;
  type: 'bKash' | 'Nagad' | 'Rocket' | 'Bank' | 'Upay' | (string & {});
  logoUrl: string;
  number: string;
  accountName: string;
  instructions: string;
  shortDescription: string;
  minAmount: number;
  maxAmount: number;
  active: boolean;
  order: number;
}

export interface DailySalesPoint {
  dateKey: string;
  label: string;
  salesBdt: number;
  orderCount: number;
}

export interface AdminOverviewStats {
  todaySalesBdt: number;
  weekSalesBdt: number;
  monthSalesBdt: number;
  todayOrderCount: number;
  pendingOrdersCount: number;
  processingOrdersCount: number;
  totalUsersCount: number;
  pendingPaymentsCount: number;
  openTicketsCount: number;
  pendingRefundsCount?: number;
}

export interface ClearTransactionalDataProgress {
  collection: string;
  collectionIndex: number;
  totalCollections: number;
  deletedSoFar: number;
  message: string;
}

export interface ClearTransactionalDataSummary {
  orders: number;
  deposits: number;
  recentFeed: number;
  tickets: number;
  refundRequests: number;
  couponUsages: number;
  paymentTransactions?: number;
  paymentWebhooks?: number;
  counters?: number;
  carts?: number;
  totalDeleted: number;
}

export interface FullWebsiteResetProgress {
  stepIndex: number;
  totalSteps: number;
  taskLabel: string;
  message: string;
}

export interface FullWebsiteResetSummary {
  ordersDeleted: number;
  depositsDeleted: number;
  recentFeedDeleted: number;
  ticketsDeleted: number;
  refundRequestsDeleted: number;
  couponUsagesDeleted: number;
  paymentTransactionsDeleted?: number;
  paymentWebhooksDeleted?: number;
  countersDeleted?: number;
  cartsDeleted?: number;
  couponsDeleted: number;
  usersDeleted: number;
  catalogProductsDeleted: number;
  siteSettingsDeleted?: number;
  adminAuditLogsDeleted?: number;
  adminsDeleted?: number;
  rtdbNodesCleared: number;
  totalFirestoreDeleted: number;
  reseeded: boolean;
}

export interface MfsChannel {
  id: PaymentMethodId;
  name: string;
  accountType: string;
  merchantNumber: string;
  colorClass: string;
  badgeText: string;
  isActive?: boolean;
}

export type AdminAuditLogAction =
  | 'REVEAL_ORDER_CREDENTIAL'
  | 'COPY_ORDER_CREDENTIAL'
  | 'COPY_ORDER_DETAILS';

export interface AdminAuditLogRecord {
  id: string;
  adminUid: string;
  adminEmail: string;
  action: AdminAuditLogAction;
  orderId: string;
  orderNumber: string;
  fieldLabel: string;
  createdAtMs: number;
}
