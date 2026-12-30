import type {
  AccountOptionChoice,
  AccountOptionGroup,
  AccountOptionSubField,
  AdminOrderFilterCriteria,
  AdminOverviewStats,
  AutomatedGatewaySettings,
  ClearTransactionalDataSummary,
  CustomFieldType,
  CustomInputField,
  DailySalesPoint,
  DepositRecord,
  EffectiveOrderStatus,
  FooterLink,
  FooterSettings,
  FullWebsiteResetSummary,
  GameBadgeType,
  GameDescriptionSettings,
  GeneralSettings,
  GlassEffectSettings,
  GlassIntensity,
  HeroSlide,
  MaintenanceSettings,
  NoticeBarSettings,
  OrderDateRangePreset,
  OrderRecord,
  OrderStatus,
  OrderStatusFilter,
  PolicyKey,
  PolicyPagesSettings,
  PopupSettings,
  RefundRequest,
  RefundStatus,
  SeoSettings,
  SiteSettings,
  StoreCategory,
  SupportSettings,
  SupportTicket,
  TopupPackage,
  TopupProduct,
  UserProfile,
} from '../types/store';
import type { AppView } from '../components/Navbar';

export const PRIMARY_ADMIN_EMAIL = 'gamerehan65@gmail.com';
export const DEFAULT_SITE_TITLE =
  'JoldiTopUp — Game Top-Up & Digital Store BD';
export const DEFAULT_SEO_META_TITLE =
  'JoldiTopUp — গেম টপ-আপ ও ডিজিটাল স্টোর বাংলাদেশ';
export const DEFAULT_SEO_META_DESCRIPTION =
  'বাংলাদেশে গেম টপ-আপ ও ডিজিটাল ভাউচার কিনুন সহজে। bKash, Nagad, Rocket পেমেন্ট। দ্রুত ডেলিভারি, ২৪/৭।';
export const DEFAULT_SEO_SETTINGS: SeoSettings = {
  metaTitle: '',
  metaDescription: '',
};
export const DEFAULT_GLASS_EFFECT: GlassEffectSettings = {
  enabled: false,
  intensity: 'medium',
};
export const GLASS_INTENSITY_OPTIONS: ReadonlyArray<{
  id: GlassIntensity;
  label: string;
  blurPx: number;
  saturatePct: number;
  bgLight: string;
  bgDark: string;
  borderLight: string;
  borderDark: string;
  description: string;
}> = [
  {
    id: 'light',
    label: 'Light',
    blurPx: 10,
    saturatePct: 135,
    bgLight: 'rgba(255, 255, 255, 0.72)',
    bgDark: 'rgba(255, 255, 255, 0.05)',
    borderLight: 'rgba(255, 255, 255, 0.45)',
    borderDark: 'rgba(255, 255, 255, 0.12)',
    description: 'Subtle frost with crisp separation and minimal GPU load.',
  },
  {
    id: 'medium',
    label: 'Medium',
    blurPx: 16,
    saturatePct: 160,
    bgLight: 'rgba(255, 255, 255, 0.6)',
    bgDark: 'rgba(255, 255, 255, 0.08)',
    borderLight: 'rgba(255, 255, 255, 0.55)',
    borderDark: 'rgba(255, 255, 255, 0.18)',
    description: 'Balanced Apple-style frosted glass with soft inner glow.',
  },
  {
    id: 'strong',
    label: 'Strong',
    blurPx: 24,
    saturatePct: 190,
    bgLight: 'rgba(255, 255, 255, 0.48)',
    bgDark: 'rgba(255, 255, 255, 0.12)',
    borderLight: 'rgba(255, 255, 255, 0.68)',
    borderDark: 'rgba(255, 255, 255, 0.26)',
    description: 'Deep liquid frost with richer translucency and sheen.',
  },
];

export function normalizeGlassEffect(
  raw: unknown,
  fallback: GlassEffectSettings = DEFAULT_GLASS_EFFECT
): GlassEffectSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...fallback };
  }
  const obj = raw as Record<string, unknown>;
  const enabled = typeof obj.enabled === 'boolean' ? obj.enabled : fallback.enabled;
  const intensityRaw = typeof obj.intensity === 'string' ? obj.intensity.trim().toLowerCase() : '';
  const intensity: GlassIntensity =
    intensityRaw === 'light' || intensityRaw === 'medium' || intensityRaw === 'strong'
      ? intensityRaw
      : fallback.intensity;
  return { enabled, intensity };
}

export function getGlassIntensitySpec(intensity: GlassIntensity) {
  return (
    GLASS_INTENSITY_OPTIONS.find((opt) => opt.id === intensity) ??
    GLASS_INTENSITY_OPTIONS[1]
  );
}

export function applyGlassEffectToDocument(
  settings?: Partial<GlassEffectSettings> | null
): GlassEffectSettings {
  const normalized = normalizeGlassEffect(settings, DEFAULT_GLASS_EFFECT);
  const spec = getGlassIntensitySpec(normalized.intensity);
  if (typeof document !== 'undefined' && document.documentElement) {
    const root = document.documentElement;
    if (root.dataset) {
      root.dataset.glass = normalized.enabled ? 'on' : 'off';
      root.dataset.glassIntensity = normalized.intensity;
    }
    const style = root.style;
    style.setProperty('--glass-blur', `${spec.blurPx}px`);
    style.setProperty('--glass-saturate', `${spec.saturatePct}%`);
    style.setProperty('--glass-bg-light', spec.bgLight);
    style.setProperty('--glass-bg-dark', spec.bgDark);
    style.setProperty('--glass-border-light', spec.borderLight);
    style.setProperty('--glass-border-dark', spec.borderDark);
  }
  return normalized;
}
export const DEFAULT_NOTICE_TEXT =
  '২৪/৭ অর্ডার গ্রহণ করা হয় · UID টপ-আপ সাধারণত ১–১০ মিনিটে এবং ম্যানুয়াল অর্ডার ১০–৩০ মিনিটে ডেলিভারি হয়। পেমেন্ট: bKash, Nagad, Rocket ও Upay।';

export const DEFAULT_NOTICE_BAR: NoticeBarSettings = {
  isEnabled: true,
  text: DEFAULT_NOTICE_TEXT,
};

export const DEFAULT_POPUP_SETTINGS: PopupSettings = {
  isEnabled: false,
  title: 'সার্ভিস তথ্য · JoldiTopUp',
  message:
    'UID টপ-আপ সাধারণত ১–১০ মিনিটে এবং লগইন বা ম্যানুয়াল অর্ডার ১০–৩০ মিনিটে ডেলিভারি হয়। সহায়তার জন্য WhatsApp বা Support Ticket ব্যবহার করুন।',
  imageUrl: '',
  ctaLabel: 'Browse Catalog',
  ctaLink: 'ff-diamond-bd',
};

export const DEFAULT_FOOTER_SETTINGS: FooterSettings = {
  siteDescription:
    'বাংলাদেশি গেম টপ-আপ, ভাউচার ও ডিজিটাল সাবস্ক্রিপশন স্টোর। bKash, Nagad, Rocket ও Upay-তে পেমেন্ট করে ১–৩০ মিনিটে ডেলিভারি পান।',
  banglaNote: 'অর্ডার বা ডিপোজিট সহায়তার জন্য সাপোর্ট টিকিট বা WhatsApp-এ যোগাযোগ করুন।',
  popularLinks: [
    { id: 'pop-1', label: 'Free Fire Diamond (BD)', target: 'ff-diamond-bd' },
    { id: 'pop-2', label: 'PUBG Mobile UC', target: 'pubg-mobile-uc' },
    { id: 'pop-3', label: 'UniPin Voucher BD', target: 'unipin-voucher-bd' },
    { id: 'pop-4', label: 'ChatGPT Plus & Subscriptions', target: 'chatgpt-plus' },
  ],
  supportLinks: [
    { id: 'sup-1', label: 'My Profile & Dashboard', target: 'profile' },
    { id: 'sup-2', label: 'Track My Orders', target: 'orders' },
    { id: 'sup-3', label: 'Add Money to Wallet', target: 'wallet' },
    { id: 'sup-4', label: 'Support Tickets & Live Chat', target: 'support' },
  ],
  helplineNumber: '+880 1700-000000',
  helplineTime: 'সকাল ৯টা – রাত ১২টা · bKash / Nagad / Rocket / Upay',
  copyrightText: '© JoldiTopUp 2026. All Rights Reserved.',
};

export const DEFAULT_SUPPORT_SETTINGS: SupportSettings = {
  whatsappNumber: '8801700000000',
  whatsappHours: '9:00 AM – 12:00 AM',
  telegramUrl: 'https://t.me/jolditopup',
  supportEmail: 'service@jolditopup.com',
  ticketCategories: [
    'Order Issue',
    'Wallet Deposit',
    'Account Help',
    'Other',
  ],
  ticketsEnabled: true,
};

export const DEFAULT_PAYMENT_GATEWAY_CONFIG: AutomatedGatewaySettings = {
  emonpayEnabled: false,
  sslcommerzEnabled: false,
  sslcommerzSandbox: true,
  sslcommerzStoreId: '',
  sslcommerzConfigured: false,
  bkashApiEnabled: false,
  bkashUsername: '',
  bkashConfigured: false,
  nagadApiEnabled: false,
  nagadMerchantId: '',
  nagadConfigured: false,
  gatewayNotice: 'JoldiTopUp Automatic Gateway (bKash, Nagad, Rocket & Cards) অটো ভেরিফিকেশন ও ম্যানুয়াল পেমেন্ট চালু আছে।',
};

export const DEFAULT_GENERAL_SETTINGS: GeneralSettings = {
  heroTitle: 'Game Top-Up & Digital Vouchers BD',
  heroSubtitle:
    'অর্ডার করতে সঠিক Player UID দিন · ডেলিভারি ১–১০ মিনিট (bKash, Nagad, Rocket ও Wallet)।',
  heroCtaLabel: 'Order Top-Up',
  checkoutInstructions:
    'নিচের {method} নম্বরে সঠিক টাকা পাঠিয়ে আপনার Sender Number এবং TrxID দিন।',
  orderSuccessMessage:
    'অর্ডার গৃহীত হয়েছে। পেমেন্ট ভেরিফাই হওয়ার পর ডেলিভারি প্রক্রিয়া শুরু হবে।',
  orderErrorMessage:
    'অর্ডার সম্পন্ন করা যায়নি। অনুগ্রহ করে Player ID ও পেমেন্ট তথ্য যাচাই করুন।',
  facebookUrl: 'https://facebook.com/jolditopup',
  whatsappNumber: '8801700000000',
  telegramUrl: 'https://t.me/jolditopup',
  minOrderAmountBdt: 5,
  minWalletDepositBdt: 10,
  showGameBadges: true,
  gameBadges: {
    'ff-diamond-bd': 'hot',
    'ff-mystery-box': 'hot',
    'pubg-mobile-uc': 'hot',
    'chatgpt-plus': 'new',
    'ff-level-up-pass': 'new',
  },
};

export const DEFAULT_MAINTENANCE_SETTINGS: MaintenanceSettings = {
  enabled: false,
  message: 'সাইটের রক্ষণাবেক্ষণ কাজ চলছে · অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।',
  estimatedReturn: '',
};

export const POLICY_PAGE_META: Record<
  PolicyKey,
  {
    key: PolicyKey;
    path: `/${PolicyKey}`;
    title: string;
    banglaTitle: string;
    subtitle: string;
  }
> = {
  terms: {
    key: 'terms',
    path: '/terms',
    title: 'Terms & Conditions',
    banglaTitle: 'শর্তাবলী ও নিয়মকানুন',
    subtitle: 'অর্ডার, পেমেন্ট ভেরিফিকেশন, সঠিক আইডি ও ডেলিভারি সময়ের নিয়মাবলি।',
  },
  refund: {
    key: 'refund',
    path: '/refund',
    title: 'Returns & Refund',
    banglaTitle: 'রিটার্ন ও রিফান্ড নীতিমালা',
    subtitle: 'অর্ডার বাতিল, ডুপ্লিকেট পেমেন্ট ও ওয়ালেট রিফান্ডের নিয়ম ও সময়সীমা।',
  },
  privacy: {
    key: 'privacy',
    path: '/privacy',
    title: 'Privacy Policy',
    banglaTitle: 'গোপনীয়তা নীতিমালা',
    subtitle: 'অর্ডার ও অ্যাকাউন্টের জন্য সংরক্ষিত তথ্যের ব্যবহার ও নিরাপত্তা নীতিমালা।',
  },
  about: {
    key: 'about',
    path: '/about',
    title: 'About',
    banglaTitle: 'আমাদের সম্পর্কে',
    subtitle: 'JoldiTopUp-এর সার্ভিস, পেমেন্ট মাধ্যম, ডেলিভারি সময় ও সাপোর্ট তথ্য।',
  },
};

export const DEFAULT_POLICY_PAGES: PolicyPagesSettings = {
  terms: `1. শর্তাবলী গ্রহণ (Acceptance of Terms)
JoldiTopUp-এ অর্ডার বা ওয়ালেট ডিপোজিট করার আগে নিচের নিয়মাবলি পড়ে সম্মতি প্রদান করতে হবে।

2. সঠিক প্লেয়ার আইডি ও তথ্য (Player UID & Account Accuracy)
অর্ডারের সময় সঠিক Player UID, Zone ID বা অ্যাকাউন্ট তথ্য দেওয়ার দায়িত্ব গ্রাহকের। ভুল আইডিতে ডেলিভারি হয়ে গেলে অর্ডার বাতিল বা পরিবর্তন করা যায় না।

3. পেমেন্ট ও TrxID ভেরিফিকেশন (Payment Verification)
bKash, Nagad, Rocket বা Upay-তে নির্ধারিত অঙ্ক পাঠিয়ে সঠিক Sender Number এবং TrxID দিতে হবে। ভুয়া, এডিটেড বা ডুপ্লিকেট TrxID দিলে অর্ডার বাতিল এবং অ্যাকাউন্ট সাসপেন্ড করা হবে।

4. ডেলিভারি সময় (Delivery Timeline)
পেমেন্ট ভেরিফিকেশনের পর UID অর্ডার সাধারণত ১–১০ মিনিটে এবং লগইন বা ম্যানুয়াল অর্ডার ১০–৩০ মিনিটে সম্পন্ন হয়। গেম সার্ভার মেইনটেন্যান্স বা ব্যাংকিং বিলম্ব থাকলে সর্বোচ্চ ৬০ মিনিট সময় লাগতে পারে।`,

  refund: `1. ডিজিটাল পণ্যের রিফান্ড নিয়ম (Digital Goods Policy)
গেম কারেন্সি, ডায়মন্ড, ইউসি ও ভাউচার কোড ডিজিটাল পণ্য হওয়ায় একবার ডেলিভারি সম্পন্ন হলে তা ফেরত বা বাতিল করা যায় না।

2. যেসব ক্ষেত্রে রিফান্ড প্রযোজ্য (Eligible Refund Cases)
• আপনার পেমেন্ট ভেরিফাইড কিন্তু স্টক বা টেকনিক্যাল সমস্যার কারণে অর্ডার সম্পন্ন না হলে।
• একই অর্ডারের জন্য দুর্ঘটনাবশত ডুপ্লিকেট পেমেন্ট হয়ে থাকলে।

3. যেসব ক্ষেত্রে রিফান্ড প্রযোজ্য নয় (Non-Refundable Cases)
গ্রাহকের ভুলে ভুল Player UID বা ভুল সার্ভারে ডেলিভারি হলে, অথবা ডেলিভারিকৃত ভাউচার কোড ব্যবহৃত হয়ে গেলে রিফান্ড দেওয়া হয় না।

4. রিফান্ড প্রক্রিয়া ও সময়সীমা (Refund Timeline)
অনুমোদিত রিফান্ড ১ থেকে ২৪ ঘণ্টার মধ্যে আপনার JoldiTopUp Wallet-এ যুক্ত করা হয়। রিফান্ডের জন্য Orders পাতা থেকে অথবা Order Number ও TrxID সহ Support Ticket খুলুন।`,

  privacy: `1. তথ্য সংগ্রহ (Information We Collect)
অর্ডার প্রসেস ও সাপোর্টের জন্য আমরা কেবল আপনার নাম, ইমেইল, মোবাইল নম্বর, গেম UID এবং পেমেন্ট রেফারেন্স (Sender Number ও TrxID) সংরক্ষণ করি।

2. তথ্যের ব্যবহার (How We Use Your Data)
• অর্ডার ও ওয়ালেট ডিপোজিট যাচাই ও ডেলিভারি সম্পন্ন করতে।
• অর্ডার ট্র্যাকিং ও রিসিট দেখাতে এবং সাপোর্ট টিকিটের সমাধান দিতে।
• ভুয়া TrxID বা অননুমোদিত অ্যাক্সেস প্রতিরোধ করতে।

3. তথ্যের নিরাপত্তা (Data Confidentiality)
আপনার ব্যক্তিগত তথ্য, মোবাইল নম্বর বা পেমেন্ট রেকর্ড কোনো তৃতীয় পক্ষের কাছে বিক্রি বা হস্তান্তর করা হয় না।

4. তথ্য সংশোধন বা মুছে ফেলা (Data Removal)
ড্যাশবোর্ড থেকে আপনি সেভ করা Player UID পরিবর্তন করতে পারবেন এবং অ্যাকাউন্টের তথ্য মুছতে সাপোর্ট টিকিটে অনুরোধ করতে পারবেন।`,

  about: `1. আমরা কারা (Who We Are)
JoldiTopUp বাংলাদেশি গ্রাহকদের জন্য একটি ডিজিটাল গেম টপ-আপ, গিফট ভাউচার ও সাবস্ক্রিপশন স্টোর, যেখানে স্থানীয় মোবাইল ব্যাংকিংয়ের মাধ্যমে BDT-তে অর্ডার করা যায়।

2. আমাদের সেবাসমূহ (What We Offer)
• Free Fire Diamonds, Weekly/Monthly Membership ও UniPin Voucher (BD)।
• PUBG Mobile UC, Mobile Legends Diamonds, CODM CP এবং অন্যান্য গেম টপ-আপ।
• ChatGPT Plus, Canva Pro, YouTube Premium ও মোবাইল ডেটা/মিনিট প্যাক।

3. পেমেন্ট ও ডেলিভারি তথ্য (Payments & Delivery)
• পেমেন্ট মাধ্যম: bKash, Nagad, Rocket, Upay এবং Joldi Wallet।
• ডেলিভারি সময়: UID অর্ডার ১–১০ মিনিট এবং লগইন/অ্যাপ সাবস্ক্রিপশন ১০–৩০ মিনিট।

4. সাপোর্ট ও যোগাযোগ (Customer Support)
সাপোর্ট সময়: প্রতিদিন সকাল ৯টা – রাত ১২টা। অর্ডার বা ডিপোজিট সমস্যায় Support Ticket অথবা WhatsApp / Telegram-এ যোগাযোগ করুন।`,
};

export function normalizePoliciesSettings(
  raw: unknown,
  defaults: PolicyPagesSettings = DEFAULT_POLICY_PAGES
): PolicyPagesSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...defaults };
  }
  const obj = raw as Record<string, unknown>;
  const readField = (key: PolicyKey): string => {
    const val = typeof obj[key] === 'string' ? obj[key].trim().slice(0, 15000) : '';
    return val || defaults[key];
  };
  return {
    terms: readField('terms'),
    refund: readField('refund'),
    privacy: readField('privacy'),
    about: readField('about'),
  };
}

export function validatePoliciesInput(
  policies: PolicyPagesSettings
): ValidationResult {
  const keys: { key: PolicyKey; label: string }[] = [
    { key: 'terms', label: 'Terms & Conditions' },
    { key: 'refund', label: 'Returns & Refund' },
    { key: 'privacy', label: 'Privacy Policy' },
    { key: 'about', label: 'About' },
  ];
  for (const item of keys) {
    const text = (policies[item.key] || '').trim();
    if (!text) {
      return {
        valid: false,
        error: `${item.label} content cannot be empty.`,
      };
    }
    if (text.length > 15000) {
      return {
        valid: false,
        error: `${item.label} content cannot exceed 15,000 characters.`,
      };
    }
  }
  return { valid: true };
}

export const DEFAULT_GAME_DESCRIPTION: GameDescriptionSettings = {
  warningNote: 'অর্ডার করার আগে নিচের নিয়মাবলি ভালোভাবে পড়ুন!',
  content: `<p><b>অর্ডার নিয়মাবলি (Order Rules):</b></p>
<ul>
<li>অর্ডার করার আগে আপনার সঠিক <b>Player UID / Account ID</b> এবং সার্ভার যাচাই করে নিন।</li>
<li>পেমেন্ট ভেরিফাই হলে সাধারণত <b>১–১০ মিনিট</b> (UID টপ-আপ) অথবা <b>১০–৩০ মিনিটের মধ্যে</b> (লগইন অর্ডার) ডেলিভারি সম্পন্ন হয়।</li>
<li>পেমেন্টের জন্য <b>bKash, Nagad, Rocket, Upay</b> অথবা <b>Joldi Wallet</b> ব্যবহার করুন এবং সঠিক Sender Number ও TrxID দিন।</li>
<li>ভুল আইডি বা ভুল সার্ভার দিলে ডেলিভারিকৃত অর্ডার রিফান্ড বা পরিবর্তনযোগ্য নয়।</li>
<li>অর্ডার বিলম্ব হলে Order Number সহ <b>Need Help? WhatsApp</b> বা <b>Support Ticket</b>-এ যোগাযোগ করুন।</li>
</ul>`,
  updatedAtMs: 0,
};

export function normalizeGameDescriptionSettings(
  raw: unknown,
  defaults: GameDescriptionSettings = DEFAULT_GAME_DESCRIPTION
): GameDescriptionSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...defaults };
  }
  const obj = raw as Record<string, unknown>;
  const content =
    typeof obj.content === 'string' && obj.content.trim()
      ? obj.content.trim().slice(0, 15000)
      : defaults.content;
  const warningNote =
    typeof obj.warningNote === 'string'
      ? obj.warningNote.trim().slice(0, 300)
      : (defaults.warningNote ?? '');
  const updatedAtMs =
    typeof obj.updatedAtMs === 'number' && Number.isFinite(obj.updatedAtMs)
      ? obj.updatedAtMs
      : defaults.updatedAtMs;
  return {
    content,
    warningNote,
    updatedAtMs,
  };
}

export function validateGameDescriptionInput(
  desc: GameDescriptionSettings
): ValidationResult {
  const content = (desc.content || '').trim();
  if (!content) {
    return {
      valid: false,
      error: 'Global description content cannot be empty.',
    };
  }
  if (content.length > 15000) {
    return {
      valid: false,
      error: 'Description content cannot exceed 15,000 characters.',
    };
  }
  if ((desc.warningNote || '').trim().length > 300) {
    return {
      valid: false,
      error: 'Warning note cannot exceed 300 characters.',
    };
  }
  return { valid: true };
}

export const DEFAULT_THEME_COLOR = '#6d28d9';

export interface ThemeColorPreset {
  id: string;
  label: string;
  hex: string;
}

export const THEME_COLOR_PRESETS: ThemeColorPreset[] = [
  { id: 'purple', label: 'Purple', hex: '#6d28d9' },
  { id: 'blue', label: 'Blue', hex: '#2563eb' },
  { id: 'green', label: 'Green', hex: '#059669' },
  { id: 'red', label: 'Red', hex: '#dc2626' },
  { id: 'orange', label: 'Orange', hex: '#ea580c' },
  { id: 'teal', label: 'Teal', hex: '#0d9488' },
  { id: 'pink', label: 'Pink', hex: '#db2777' },
];

export function normalizeHexColor(
  raw: unknown,
  fallback: string = DEFAULT_THEME_COLOR
): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(trimmed)) {
    const expanded = trimmed
      .split('')
      .map((ch) => ch + ch)
      .join('')
      .toLowerCase();
    return `#${expanded}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(trimmed)) {
    return `#${trimmed.toLowerCase()}`;
  }
  return fallback;
}

export function validateThemeColorInput(raw: string): ValidationResult {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      error: 'Please choose or enter a theme colour hex code.',
    };
  }
  const body = trimmed.replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(body) && !/^[0-9a-fA-F]{3}$/.test(body)) {
    return {
      valid: false,
      error: 'Enter a valid 6-digit hex colour code (e.g. #6d28d9).',
    };
  }
  return { valid: true };
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = normalizeHexColor(hex).slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function rgbTupleToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

function mixHexColors(hexA: string, hexB: string, weightB: number): string {
  const [r1, g1, b1] = hexToRgbTuple(hexA);
  const [r2, g2, b2] = hexToRgbTuple(hexB);
  const w = Math.max(0, Math.min(1, weightB));
  return rgbTupleToHex(
    r1 + (r2 - r1) * w,
    g1 + (g2 - g1) * w,
    b1 + (b2 - b1) * w
  );
}

function getRelativeLuminance(hex: string): number {
  const [r8, g8, b8] = hexToRgbTuple(hex);
  const toLinear = (c: number) => {
    const srgb = c / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r8) + 0.7152 * toLinear(g8) + 0.0722 * toLinear(b8);
}

export interface ThemeColorScale {
  hex: string;
  onPrimary: '#ffffff' | '#0f172a';
  hover: string;
  softBg: string;
  softText: string;
  pageBg: string;
  cardBg: string;
  surfaceSubtle: string;
  cardBorder: string;
  navbarBg: string;
  footerBg: string;
  footerBorder: string;
  pageBgDark: string;
  cardBgDark: string;
  surfaceSubtleDark: string;
  cardBorderDark: string;
  navbarBgDark: string;
  textPrimary: string;
  textSecondary: string;
  textPrimaryDark: string;
  textSecondaryDark: string;
  scale: {
    50: string;
    100: string;
    200: string;
    300: string;
    400: string;
    500: string;
    600: string;
    700: string;
    800: string;
    900: string;
    950: string;
  };
}

export function computeThemeColorScale(rawHex: string): ThemeColorScale {
  const hex = normalizeHexColor(rawHex, DEFAULT_THEME_COLOR);
  const lum = getRelativeLuminance(hex);
  const onPrimary: '#ffffff' | '#0f172a' = lum > 0.36 ? '#0f172a' : '#ffffff';
  const safeAccent600 = lum > 0.36 ? mixHexColors(hex, '#0f172a', 0.44) : hex;
  const safeAccent700 = mixHexColors(safeAccent600, '#0f172a', 0.18);
  const safeAccent800 = mixHexColors(safeAccent600, '#0f172a', 0.34);
  const safeAccent900 = mixHexColors(safeAccent600, '#0f172a', 0.52);
  const safeAccent950 = mixHexColors(safeAccent600, '#090d16', 0.72);
  const softBg = mixHexColors(hex, '#ffffff', 0.9);

  return {
    hex,
    onPrimary,
    hover: mixHexColors(hex, '#0f172a', 0.14),
    softBg,
    softText: safeAccent800,
    pageBg: mixHexColors(hex, '#ffffff', 0.8),
    cardBg: mixHexColors(hex, '#ffffff', 0.96),
    surfaceSubtle: mixHexColors(hex, '#ffffff', 0.86),
    cardBorder: mixHexColors(hex, '#cbd5e1', 0.72),
    navbarBg: mixHexColors(hex, '#ffffff', 0.88),
    footerBg: mixHexColors(hex, '#060e1a', 0.88),
    footerBorder: mixHexColors(hex, '#16253a', 0.62),
    pageBgDark: mixHexColors(hex, '#07111f', 0.88),
    cardBgDark: mixHexColors(hex, '#0d1b2e', 0.85),
    surfaceSubtleDark: mixHexColors(hex, '#13243c', 0.8),
    cardBorderDark: mixHexColors(hex, '#1e334f', 0.56),
    navbarBgDark: mixHexColors(hex, '#081526', 0.84),
    textPrimary: '#0f172a',
    textSecondary: '#475569',
    textPrimaryDark: '#f8fafc',
    textSecondaryDark: '#cbd5e1',
    scale: {
      50: mixHexColors(hex, '#ffffff', 0.93),
      100: mixHexColors(hex, '#ffffff', 0.86),
      200: mixHexColors(hex, '#ffffff', 0.72),
      300: mixHexColors(hex, '#ffffff', 0.5),
      400: mixHexColors(hex, '#ffffff', 0.26),
      500: mixHexColors(hex, '#ffffff', 0.1),
      600: safeAccent600,
      700: safeAccent700,
      800: safeAccent800,
      900: safeAccent900,
      950: safeAccent950,
    },
  };
}

export const THEME_COLOR_CACHE_KEY = 'jolditopup_theme_color_cache';

export function getCachedThemeColor(): string {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const cached = window.localStorage.getItem(THEME_COLOR_CACHE_KEY);
      if (cached && /^#[0-9a-fA-F]{3,6}$/.test(cached.trim())) {
        return normalizeHexColor(cached, DEFAULT_THEME_COLOR);
      }
    }
  } catch {
    // Ignore restricted storage environments
  }
  return DEFAULT_THEME_COLOR;
}

function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgbTuple(normalizeHexColor(hex, DEFAULT_THEME_COLOR));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

let themeTransitionTimer: number | null = null;

export function applyThemeColorToDocument(rawHex?: string): ThemeColorScale {
  const palette = computeThemeColorScale(rawHex ?? DEFAULT_THEME_COLOR);
  if (rawHex) {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(THEME_COLOR_CACHE_KEY, palette.hex);
      }
    } catch {
      // Ignore restricted storage environments
    }
  }
  if (typeof document !== 'undefined' && document.documentElement) {
    const root = document.documentElement;
    const rootStyle = root.style;
    const prevColor = root.dataset?.themeColor;
    const isColorChange = Boolean(prevColor && prevColor !== palette.hex);

    if (isColorChange && typeof window !== 'undefined') {
      root.dataset.themeTransitioning = 'true';
      if (themeTransitionTimer) {
        window.clearTimeout(themeTransitionTimer);
      }
      themeTransitionTimer = window.setTimeout(() => {
        delete root.dataset.themeTransitioning;
        themeTransitionTimer = null;
      }, 360);
    }

    if (root.dataset) {
      root.dataset.themeColor = palette.hex;
    }

    // Core primary accent tokens
    rootStyle.setProperty('--primary-color', palette.hex);
    rootStyle.setProperty('--primary-hover', palette.hover);
    rootStyle.setProperty('--primary-active', palette.scale[700]);
    rootStyle.setProperty('--primary-light', palette.softBg);
    rootStyle.setProperty('--primary-accent-light', palette.scale[300]);
    rootStyle.setProperty('--primary-dark', palette.scale[900]);
    rootStyle.setProperty('--primary-soft', palette.softBg);
    rootStyle.setProperty('--primary-text', palette.scale[700]);
    rootStyle.setProperty('--primary-border', palette.scale[500]);
    rootStyle.setProperty('--primary-border-soft', palette.scale[200]);
    rootStyle.setProperty('--primary-on', palette.onPrimary);

    // Theme-aware loading skeleton tokens (dark, glass, and light modes)
    rootStyle.setProperty('--skeleton-bg', hexToRgba(palette.hex, 0.18));
    rootStyle.setProperty('--skeleton-highlight', hexToRgba(palette.hex, 0.3));
    rootStyle.setProperty('--skeleton-border', hexToRgba(palette.hex, 0.35));
    rootStyle.setProperty('--skeleton-bg-light', hexToRgba(palette.hex, 0.1));
    rootStyle.setProperty('--skeleton-highlight-light', hexToRgba(palette.hex, 0.18));
    rootStyle.setProperty('--skeleton-border-light', hexToRgba(palette.hex, 0.24));

    // Harmonious site-wide light canvas surfaces (pre-computed hex for 100% browser support)
    rootStyle.setProperty('--page-bg', palette.pageBg);
    rootStyle.setProperty('--card-bg', palette.cardBg);
    rootStyle.setProperty('--surface-subtle', palette.surfaceSubtle);
    rootStyle.setProperty('--card-border', palette.cardBorder);
    rootStyle.setProperty('--navbar-bg', palette.navbarBg);
    rootStyle.setProperty('--footer-bg', palette.footerBg);
    rootStyle.setProperty('--footer-border', palette.footerBorder);

    // Harmonious site-wide dark canvas surfaces (storefront default + product/cart/checkout/wallet/policies)
    rootStyle.setProperty('--page-bg-dark', palette.pageBgDark);
    rootStyle.setProperty('--card-bg-dark', palette.cardBgDark);
    rootStyle.setProperty('--surface-subtle-dark', palette.surfaceSubtleDark);
    rootStyle.setProperty('--card-border-dark', palette.cardBorderDark);
    rootStyle.setProperty('--navbar-bg-dark', palette.navbarBgDark);

    // Readable neutral text tokens
    rootStyle.setProperty('--text-primary', palette.textPrimary);
    rootStyle.setProperty('--text-secondary', palette.textSecondary);
    rootStyle.setProperty('--text-primary-dark', palette.textPrimaryDark);
    rootStyle.setProperty('--text-secondary-dark', palette.textSecondaryDark);

    // Legacy aliases kept in sync
    rootStyle.setProperty('--theme-primary', palette.hex);
    rootStyle.setProperty('--theme-primary-hover', palette.hover);
    rootStyle.setProperty('--theme-primary-on', palette.onPrimary);
    rootStyle.setProperty('--theme-primary-soft', palette.softBg);

    const steps = ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950'] as const;
    for (const step of steps) {
      const value = palette.scale[step];
      rootStyle.setProperty(`--color-violet-${step}`, value);
      rootStyle.setProperty(`--color-purple-${step}`, value);
    }

    const metaTheme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.content = palette.hex;
    }
  }
  return palette;
}

export function normalizeSeoSettings(raw: unknown): SeoSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SEO_SETTINGS };
  }
  const obj = raw as Record<string, unknown>;
  const metaTitle =
    typeof obj.metaTitle === 'string'
      ? obj.metaTitle.trim().slice(0, 160)
      : '';
  const metaDescription =
    typeof obj.metaDescription === 'string'
      ? obj.metaDescription.trim().slice(0, 500)
      : '';
  const updatedAtMs =
    typeof obj.updatedAtMs === 'number' && Number.isFinite(obj.updatedAtMs)
      ? obj.updatedAtMs
      : undefined;
  return updatedAtMs !== undefined
    ? { metaTitle, metaDescription, updatedAtMs }
    : { metaTitle, metaDescription };
}

export function validateSeoSettingsInput(seo: SeoSettings): ValidationResult {
  const title = (seo.metaTitle || '').trim();
  const description = (seo.metaDescription || '').trim();

  if (title.length > 160) {
    return {
      valid: false,
      error: 'Meta Title cannot exceed 160 characters.',
    };
  }
  if (description.length > 500) {
    return {
      valid: false,
      error: 'Meta Description cannot exceed 500 characters.',
    };
  }
  return { valid: true };
}

export function resolveEffectiveSeoMetadata(
  seo: SeoSettings | undefined,
  fallbacks: { title?: string; description?: string } = {}
): { title: string; description: string } {
  const fallbackTitle =
    (fallbacks.title || '').trim() || DEFAULT_SEO_META_TITLE;
  const fallbackDescription =
    (fallbacks.description || '').trim() || DEFAULT_SEO_META_DESCRIPTION;

  const customTitle = (seo?.metaTitle || '').trim();
  const customDescription = (seo?.metaDescription || '').trim();

  return {
    title: customTitle || fallbackTitle,
    description: customDescription || fallbackDescription,
  };
}

export function applySeoMetadataToDocument(meta: {
  title: string;
  description: string;
}): void {
  if (typeof document === 'undefined') return;
  const cleanTitle = (meta.title || '').trim() || DEFAULT_SEO_META_TITLE;
  const cleanDescription =
    (meta.description || '').trim() || DEFAULT_SEO_META_DESCRIPTION;

  if (document.title !== cleanTitle) {
    document.title = cleanTitle;
  }

  const upsertMeta = (
    attr: 'name' | 'property',
    key: string,
    content: string
  ) => {
    if (!document.head && !document.querySelector) return;
    const selector = `meta[${attr}="${key}"]`;
    let el = document.querySelector<HTMLMetaElement>(selector);
    if (!el && typeof document.createElement === 'function' && document.head) {
      el = document.createElement('meta');
      el.setAttribute(attr, key);
      document.head.appendChild(el);
    }
    if (el && el.getAttribute('content') !== content) {
      el.setAttribute('content', content);
      el.content = content;
    }
  };

  upsertMeta('name', 'description', cleanDescription);
  upsertMeta('property', 'og:title', cleanTitle);
  upsertMeta('property', 'og:description', cleanDescription);
  upsertMeta('name', 'twitter:title', cleanTitle);
  upsertMeta('name', 'twitter:description', cleanDescription);
}

export function getActiveSortedPackages(
  packages: TopupPackage[]
): TopupPackage[] {
  return packages
    .map((pkg, idx) => ({ pkg, idx }))
    .filter(({ pkg }) => pkg.isActive !== false)
    .sort((a, b) => {
      const orderA =
        typeof a.pkg.order === 'number' && Number.isFinite(a.pkg.order)
          ? a.pkg.order
          : a.idx;
      const orderB =
        typeof b.pkg.order === 'number' && Number.isFinite(b.pkg.order)
          ? b.pkg.order
          : b.idx;
      if (orderA !== orderB) return orderA - orderB;
      return a.idx - b.idx;
    })
    .map(({ pkg }) => pkg);
}

export function formatBdtDecimals(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  return `৳${safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function getMinProductPrice(packages: TopupPackage[]): number | null {
  if (!Array.isArray(packages) || packages.length === 0) {
    return null;
  }
  const active = getActiveSortedPackages(packages);
  const source = active.length > 0 ? active : packages;
  const prices = source
    .map((p) => Number(p.priceBdt))
    .filter((n) => Number.isFinite(n) && n >= 0);

  if (prices.length === 0) {
    return null;
  }
  return Math.min(...prices);
}

export function formatPackagePriceRange(packages: TopupPackage[]): string {
  const active = getActiveSortedPackages(packages);
  const source = active.length > 0 ? active : packages;
  const prices = source
    .map((p) => Number(p.priceBdt))
    .filter((n) => Number.isFinite(n) && n >= 0);

  if (prices.length === 0) {
    return formatBdtDecimals(0);
  }
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  if (min === max) {
    return formatBdtDecimals(min);
  }
  return `${formatBdtDecimals(min)} – ${formatBdtDecimals(max)}`;
}

export function normalizeMaintenanceSettings(
  raw: unknown,
  defaults: MaintenanceSettings = DEFAULT_MAINTENANCE_SETTINGS
): MaintenanceSettings {
  if (!raw || typeof raw !== 'object') {
    return {
      enabled: false,
      message: defaults.message,
      estimatedReturn: defaults.estimatedReturn ?? '',
    };
  }
  const obj = raw as Record<string, unknown>;
  const rawMessage =
    typeof obj.message === 'string' ? obj.message.trim().slice(0, 500) : '';
  const rawEstimatedReturn =
    typeof obj.estimatedReturn === 'string'
      ? obj.estimatedReturn.trim().slice(0, 120)
      : '';
  return {
    enabled: obj.enabled === true,
    message: rawMessage || defaults.message,
    estimatedReturn: rawEstimatedReturn,
  };
}

export function validateMaintenanceSettingsInput(
  maintenance: MaintenanceSettings
): ValidationResult {
  const cleanMessage = (maintenance.message || '').trim();
  if (maintenance.enabled && !cleanMessage) {
    return {
      valid: false,
      error: 'Please enter a custom maintenance message before enabling Maintenance Mode.',
    };
  }
  if (cleanMessage.length > 500) {
    return {
      valid: false,
      error: 'Maintenance message cannot exceed 500 characters.',
    };
  }
  if ((maintenance.estimatedReturn || '').trim().length > 120) {
    return {
      valid: false,
      error: 'Estimated return time cannot exceed 120 characters.',
    };
  }
  return { valid: true };
}

export type MaintenanceGateState = 'loading' | 'maintenance' | 'allow';

export interface MaintenanceGateInput {
  maintenanceLoading: boolean;
  maintenanceEnabled: boolean;
  isAdminRoute: boolean;
  authLoading: boolean;
  isAuthenticated: boolean;
  isAdmin: boolean;
  adminCheckLoading: boolean;
}

export function resolveMaintenanceGateState(
  input: MaintenanceGateInput
): MaintenanceGateState {
  if (input.maintenanceLoading) {
    return 'loading';
  }
  if (!input.maintenanceEnabled) {
    return 'allow';
  }
  if (input.isAuthenticated && input.isAdmin) {
    return 'allow';
  }
  if (input.isAdminRoute) {
    return 'allow';
  }
  return 'maintenance';
}

export function validateGeneralSettingsInput(
  general: GeneralSettings
): ValidationResult {
  if (general.heroTitle.trim().length > 120) {
    return { valid: false, error: 'Homepage Hero Title cannot exceed 120 characters.' };
  }
  if (general.heroSubtitle.trim().length > 300) {
    return { valid: false, error: 'Homepage Hero Subtitle cannot exceed 300 characters.' };
  }
  if (general.heroCtaLabel.trim().length > 60) {
    return { valid: false, error: 'CTA button text cannot exceed 60 characters.' };
  }
  if (
    !general.checkoutInstructions.trim() ||
    general.checkoutInstructions.trim().length > 500
  ) {
    return {
      valid: false,
      error: 'Checkout instructions must be between 1 and 500 characters.',
    };
  }
  if (
    !general.orderSuccessMessage.trim() ||
    general.orderSuccessMessage.trim().length > 240
  ) {
    return {
      valid: false,
      error: 'Order success toast message must be between 1 and 240 characters.',
    };
  }
  if (
    !general.orderErrorMessage.trim() ||
    general.orderErrorMessage.trim().length > 240
  ) {
    return {
      valid: false,
      error: 'Order error toast message must be between 1 and 240 characters.',
    };
  }
  if (
    general.facebookUrl.trim() &&
    !isSafeHttpOrRelativeUrl(general.facebookUrl, false)
  ) {
    return {
      valid: false,
      error: 'Facebook Page URL must start with https:// or http://.',
    };
  }
  if (general.whatsappNumber.trim().length > 30) {
    return {
      valid: false,
      error: 'WhatsApp number cannot exceed 30 characters.',
    };
  }
  if (
    general.telegramUrl.trim() &&
    !isSafeHttpOrRelativeUrl(general.telegramUrl, false)
  ) {
    return {
      valid: false,
      error: 'Telegram link must start with https:// or http://.',
    };
  }
  if (
    !Number.isFinite(general.minOrderAmountBdt) ||
    general.minOrderAmountBdt < 1 ||
    general.minOrderAmountBdt > 50000
  ) {
    return {
      valid: false,
      error: 'Minimum top-up amount must be between ৳1 and ৳50,000.',
    };
  }
  if (
    !Number.isFinite(general.minWalletDepositBdt) ||
    general.minWalletDepositBdt < 1 ||
    general.minWalletDepositBdt > 50000
  ) {
    return {
      valid: false,
      error: 'Minimum wallet add money amount must be between ৳1 and ৳50,000.',
    };
  }
  return { valid: true };
}

export function resolveGameBadge(
  product: Pick<TopupProduct, 'id' | 'badge'>,
  general?: GeneralSettings
): GameBadgeType {
  if (general && general.showGameBadges === false) {
    return 'none';
  }
  const mapBadge = general?.gameBadges?.[product.id];
  if (mapBadge === 'hot' || mapBadge === 'new' || mapBadge === 'none') {
    return mapBadge;
  }
  if (product.badge === 'hot' || product.badge === 'new') {
    return product.badge;
  }
  return 'none';
}

export function formatCheckoutInstructions(
  template: string | undefined,
  vars: { amount: string; method: string; number: string }
): string {
  const base =
    (template || '').trim() || DEFAULT_GENERAL_SETTINGS.checkoutInstructions;
  return base
    .replace(/\{amount\}/gi, vars.amount)
    .replace(/\{method\}/gi, vars.method)
    .replace(/\{number\}/gi, vars.number);
}

export function validateNoticeBarInput(
  isEnabled: boolean,
  text: string
): ValidationResult {
  const trimmed = (text || '').trim();
  if (isEnabled && trimmed.length === 0) {
    return { valid: false, error: 'Notice text cannot be empty when notice is enabled.' };
  }
  if (trimmed.length > 500) {
    return { valid: false, error: 'Notice text cannot exceed 500 characters.' };
  }
  return { valid: true };
}

export function validatePopupSettingsInput(popup: PopupSettings): ValidationResult {
  const title = (popup.title || '').trim();
  const message = (popup.message || '').trim();
  const imageUrl = (popup.imageUrl || '').trim();
  const ctaLink = (popup.ctaLink || '').trim();

  if (popup.isEnabled && title.length < 2) {
    return { valid: false, error: 'Popup title must be at least 2 characters when enabled.' };
  }
  if (title.length > 120) {
    return { valid: false, error: 'Popup title cannot exceed 120 characters.' };
  }
  if (popup.isEnabled && message.length < 5) {
    return { valid: false, error: 'Popup message must be at least 5 characters when enabled.' };
  }
  if (message.length > 1000) {
    return { valid: false, error: 'Popup message cannot exceed 1000 characters.' };
  }
  if (imageUrl && !isSafeHttpOrRelativeUrl(imageUrl, false)) {
    return { valid: false, error: 'Popup image URL must start with https://, http://, or /.' };
  }
  if (ctaLink && !isSafeHttpOrRelativeUrl(ctaLink, true)) {
    return { valid: false, error: 'Popup CTA link must be a valid URL, route, or product ID.' };
  }
  return { valid: true };
}

export function validateFooterSettingsInput(footer: FooterSettings): ValidationResult {
  if (!footer.siteDescription.trim() || footer.siteDescription.trim().length > 500) {
    return { valid: false, error: 'Site description must be between 1 and 500 characters.' };
  }
  if (footer.banglaNote.trim().length > 300) {
    return { valid: false, error: 'Support note cannot exceed 300 characters.' };
  }
  if (footer.helplineNumber.trim().length > 60) {
    return { valid: false, error: 'Helpline number cannot exceed 60 characters.' };
  }
  if (footer.helplineTime.trim().length > 120) {
    return { valid: false, error: 'Helpline schedule text cannot exceed 120 characters.' };
  }
  if (!footer.copyrightText.trim() || footer.copyrightText.trim().length > 140) {
    return { valid: false, error: 'Copyright text must be between 1 and 140 characters.' };
  }
  for (const link of [...footer.popularLinks, ...footer.supportLinks]) {
    if (!link.label.trim() || link.label.trim().length > 80) {
      return { valid: false, error: 'Each footer link label must be 1–80 characters.' };
    }
    if (!link.target.trim() || !isSafeHttpOrRelativeUrl(link.target, true)) {
      return {
        valid: false,
        error: `Invalid footer link target for "${link.label || 'link'}". Use a product ID, view name, /, #, or https:// URL.`,
      };
    }
  }
  return { valid: true };
}

export function normalizeWhatsAppDigits(rawNumber?: string): string {
  const digits = (rawNumber ?? '').replace(/[^\d]/g, '');
  if (digits.length < 6) return '';
  if (digits.length === 11 && digits.startsWith('01')) {
    return `88${digits}`;
  }
  return digits;
}

export function buildWhatsAppUrl(rawNumber?: string): string | null {
  const digits = normalizeWhatsAppDigits(rawNumber);
  return digits ? `https://wa.me/${digits}` : null;
}

export function validateSupportSettingsInput(support: SupportSettings): ValidationResult {
  if (support.whatsappNumber.trim().length > 30) {
    return { valid: false, error: 'WhatsApp number cannot exceed 30 characters.' };
  }
  if (support.telegramUrl.trim() && !isSafeHttpOrRelativeUrl(support.telegramUrl, false)) {
    return { valid: false, error: 'Telegram URL must start with https:// or http://.' };
  }
  if (support.supportEmail.trim().length > 120) {
    return { valid: false, error: 'Support email cannot exceed 120 characters.' };
  }
  const cleanCats = support.ticketCategories.map((c) => c.trim()).filter(Boolean);
  if (support.ticketsEnabled && cleanCats.length === 0) {
    return { valid: false, error: 'Provide at least one support ticket category.' };
  }
  return { valid: true };
}

export function validateAutomatedGatewayInput(
  config: AutomatedGatewaySettings
): ValidationResult {
  if (config.sslcommerzEnabled && config.sslcommerzStoreId.trim().length < 3) {
    return {
      valid: false,
      error: 'Enter a valid SSLCommerz Store ID before enabling SSLCommerz.',
    };
  }
  if (config.bkashApiEnabled && config.bkashUsername.trim().length < 2) {
    return {
      valid: false,
      error: 'Enter your bKash Merchant Username before enabling bKash API.',
    };
  }
  if (config.nagadApiEnabled && config.nagadMerchantId.trim().length < 2) {
    return {
      valid: false,
      error: 'Enter your Nagad Merchant ID before enabling Nagad API.',
    };
  }
  if (config.gatewayNotice.trim().length > 240) {
    return { valid: false, error: 'Gateway notice cannot exceed 240 characters.' };
  }
  return { valid: true };
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export function isSafeHttpOrRelativeUrl(
  raw: string,
  allowHashOrSlug = false
): boolean {
  const val = raw.trim();
  if (!val || val.length > 2000) return false;
  const lower = val.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('file:')
  ) {
    return false;
  }
  if (/^https?:\/\//i.test(val)) return true;
  if (val.startsWith('/')) return true;
  if (allowHashOrSlug && (val.startsWith('#') || /^[a-z0-9_-]{2,80}$/i.test(val))) {
    return true;
  }
  return false;
}

export function validateSiteBrandingInput(
  siteTitle: string,
  faviconUrl: string,
  logoUrl = ''
): ValidationResult {
  const title = siteTitle.trim();
  if (title.length < 2 || title.length > 100) {
    return {
      valid: false,
      error: 'Site title must be between 2 and 100 characters.',
    };
  }
  const icon = faviconUrl.trim();
  if (icon.length > 0 && !isSafeHttpOrRelativeUrl(icon, false)) {
    return {
      valid: false,
      error: 'Favicon URL must start with https://, http://, or /.',
    };
  }
  const logo = logoUrl.trim();
  if (logo.length > 0 && !isSafeHttpOrRelativeUrl(logo, false)) {
    return {
      valid: false,
      error: 'Main Logo URL must start with https://, http://, or /.',
    };
  }
  return { valid: true };
}

export function validateBannerInput(
  imageUrl: string,
  redirectLink: string,
  title = ''
): ValidationResult {
  const img = imageUrl.trim();
  if (!img) {
    return { valid: false, error: 'Banner Image URL is required.' };
  }
  if (!isSafeHttpOrRelativeUrl(img, false)) {
    return {
      valid: false,
      error: 'Banner Image URL must start with https://, http://, or /.',
    };
  }
  const link = redirectLink.trim();
  if (link.length > 0 && !isSafeHttpOrRelativeUrl(link, true)) {
    return {
      valid: false,
      error:
        'Redirect link must start with https://, http://, /, #, or a product ID.',
    };
  }
  if (title.trim().length > 120) {
    return {
      valid: false,
      error: 'Banner headline cannot exceed 120 characters.',
    };
  }
  return { valid: true };
}

export type AdminStatusCache = Record<string, boolean>;

export function isRealtimeAdminSnapshotTrue(value: unknown): boolean {
  return value === true;
}

export function getCachedAdminStatus(
  cache: AdminStatusCache,
  uid: string | null | undefined
): boolean | undefined {
  if (!uid) return undefined;
  return Object.prototype.hasOwnProperty.call(cache, uid)
    ? cache[uid]
    : undefined;
}

export function isAdminAccessAllowed(
  isAuthenticated: boolean,
  isRealtimeAdmin: boolean | null | undefined
): boolean {
  if (!isAuthenticated) return false;
  return isRealtimeAdmin === true;
}

export interface ResolvedRouteState {
  view: AppView;
  productId?: string;
  orderId?: string;
}

function extractTrailingRouteSegment(
  rawSource: string,
  lowercasePrefix: string
): string | undefined {
  if (!rawSource.toLowerCase().startsWith(lowercasePrefix)) {
    return undefined;
  }
  const segment = rawSource.slice(lowercasePrefix.length).split('/')[0]?.trim();
  if (!segment) return undefined;
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

export function resolveRouteStateFromUrl(
  pathname: string,
  hash: string,
  search: string
): ResolvedRouteState {
  const rawPath = (pathname || '').trim().replace(/\/+$/, '') || '/';
  const cleanPath = rawPath.toLowerCase();
  const rawHash = (hash || '').trim();
  const cleanHash = rawHash.toLowerCase();
  const normalizedSearch = (search || '').replace(/\?(?=.)/g, (m, offset) =>
    offset === 0 ? '?' : '&'
  );
  const params = new URLSearchParams(normalizedSearch);
  const viewParam = (params.get('view') || '').trim().toLowerCase();

  if (
    cleanPath === '/admin-login' ||
    cleanPath.startsWith('/admin-login/') ||
    cleanHash === '#admin-login' ||
    cleanHash.startsWith('#admin-login/') ||
    viewParam === 'admin-login'
  ) {
    return { view: 'admin-login' };
  }

  if (
    cleanPath === '/admin' ||
    cleanPath.startsWith('/admin/') ||
    cleanHash === '#admin' ||
    cleanHash.startsWith('#admin/') ||
    viewParam === 'admin'
  ) {
    return { view: 'admin' };
  }

  if (
    cleanPath === '/payment/success' ||
    cleanPath.startsWith('/payment/success/') ||
    cleanHash === '#payment/success' ||
    cleanHash.startsWith('#payment/success/') ||
    cleanPath === '/payment-success' ||
    cleanPath.startsWith('/payment-success/') ||
    cleanHash === '#payment-success' ||
    cleanHash.startsWith('#payment-success/') ||
    viewParam === 'payment-success'
  ) {
    return { view: 'payment-success' };
  }

  if (
    cleanPath === '/order-success' ||
    cleanPath.startsWith('/order-success/') ||
    cleanHash === '#order-success' ||
    cleanHash.startsWith('#order-success/') ||
    viewParam === 'order-success'
  ) {
    const orderId =
      extractTrailingRouteSegment(rawHash, '#order-success/') ||
      extractTrailingRouteSegment(rawPath, '/order-success/') ||
      (params.get('orderId') ||
        (viewParam === 'order-success' ? params.get('id') : '') ||
        '')
        .trim() ||
      undefined;
    return { view: 'order-success', orderId };
  }

  if (
    cleanPath === '/payment' ||
    cleanPath.startsWith('/payment/') ||
    cleanHash === '#payment' ||
    cleanHash.startsWith('#payment/') ||
    viewParam === 'payment'
  ) {
    return { view: 'payment' };
  }

  if (
    cleanPath === '/checkout' ||
    cleanPath.startsWith('/checkout/') ||
    cleanHash === '#checkout' ||
    cleanHash.startsWith('#checkout/') ||
    viewParam === 'checkout'
  ) {
    return { view: 'checkout' };
  }

  if (
    cleanPath === '/cart' ||
    cleanPath.startsWith('/cart/') ||
    cleanHash === '#cart' ||
    cleanHash.startsWith('#cart/') ||
    viewParam === 'cart'
  ) {
    return { view: 'cart' };
  }

  if (
    cleanPath === '/orders' ||
    cleanPath.startsWith('/orders/') ||
    cleanHash === '#orders' ||
    cleanHash.startsWith('#orders/') ||
    viewParam === 'orders'
  ) {
    return { view: 'orders' };
  }

  if (
    cleanPath === '/wallet' ||
    cleanPath.startsWith('/wallet/') ||
    cleanHash === '#wallet' ||
    cleanHash.startsWith('#wallet/') ||
    viewParam === 'wallet'
  ) {
    return { view: 'wallet' };
  }

  if (
    cleanPath === '/profile' ||
    cleanPath.startsWith('/profile/') ||
    cleanHash === '#profile' ||
    cleanHash.startsWith('#profile/') ||
    viewParam === 'profile'
  ) {
    return { view: 'profile' };
  }

  if (
    cleanPath === '/support' ||
    cleanPath.startsWith('/support/') ||
    cleanHash === '#support' ||
    cleanHash.startsWith('#support/') ||
    viewParam === 'support'
  ) {
    return { view: 'support' };
  }

  if (
    cleanPath === '/product' ||
    cleanPath.startsWith('/product/') ||
    cleanHash === '#product' ||
    cleanHash.startsWith('#product/') ||
    viewParam === 'product'
  ) {
    const productId =
      extractTrailingRouteSegment(rawHash, '#product/') ||
      extractTrailingRouteSegment(rawPath, '/product/') ||
      (params.get('productId') ||
        params.get('product') ||
        (viewParam === 'product' ? params.get('id') : '') ||
        '')
        .trim() ||
      undefined;
    return { view: 'product', productId };
  }

  const policyRoutes: PolicyKey[] = ['terms', 'refund', 'privacy', 'about'];
  for (const policy of policyRoutes) {
    if (
      cleanPath === `/${policy}` ||
      cleanPath.startsWith(`/${policy}/`) ||
      cleanHash === `#${policy}` ||
      cleanHash.startsWith(`#${policy}/`) ||
      viewParam === policy
    ) {
      return { view: policy };
    }
  }

  return { view: 'home' };
}

export function resolveRouteViewFromUrl(
  pathname: string,
  hash: string,
  search: string
): AppView {
  return resolveRouteStateFromUrl(pathname, hash, search).view;
}

export function buildRouteUrlForView(
  view: AppView,
  options?: {
    productId?: string;
    orderId?: string;
    currentPathname?: string;
    currentHash?: string;
    currentSearch?: string;
  }
): string {
  if (view === 'home') {
    return '/';
  }
  if (view === 'product') {
    const pid = (options?.productId || '').trim();
    return pid ? `/#product/${encodeURIComponent(pid)}` : '/#product';
  }
  if (view === 'order-success') {
    const oid = (options?.orderId || '').trim();
    return oid ? `/#order-success/${encodeURIComponent(oid)}` : '/#order-success';
  }
  if (view === 'payment-success') {
    const search = (options?.currentSearch || '').trim();
    return search ? `/payment/success${search}` : '/payment/success';
  }
  if (isPolicyRouteView(view)) {
    return POLICY_PAGE_META[view].path;
  }
  if (view === 'admin') {
    const curPath = (options?.currentPathname || '').trim();
    const curHash = (options?.currentHash || '').trim();
    if (
      curPath.toLowerCase().startsWith('/admin') &&
      !curPath.toLowerCase().startsWith('/admin-login')
    ) {
      return curPath;
    }
    if (
      curHash.toLowerCase().startsWith('#admin') &&
      !curHash.toLowerCase().startsWith('#admin-login')
    ) {
      return `/${curHash}`;
    }
    return '/#admin';
  }
  if (view === 'admin-login') {
    return '/#admin-login';
  }
  return `/#${view}`;
}

export function isPolicyRouteView(view: string): view is PolicyKey {
  return view === 'terms' || view === 'refund' || view === 'privacy' || view === 'about';
}

export function isAdminRouteView(view: string): boolean {
  return view === 'admin' || view === 'admin-login';
}

export function isManualPaymentOrder(
  order: Pick<OrderRecord, 'paymentMethod'>
): boolean {
  const method = String(order.paymentMethod || '').trim().toLowerCase();
  return method !== 'wallet' && method !== 'emonpay';
}

export function computeAdminOverviewStats(
  orders: OrderRecord[],
  deposits: DepositRecord[],
  users: UserProfile[],
  tickets: SupportTicket[],
  nowMs = Date.now(),
  refunds: RefundRequest[] = []
): AdminOverviewStats {
  const now = new Date(nowMs);
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const startOfWeek = startOfToday - 6 * 24 * 60 * 60 * 1000;
  const startOfMonth = new Date(
    now.getFullYear(),
    now.getMonth(),
    1
  ).getTime();

  let todaySalesBdt = 0;
  let weekSalesBdt = 0;
  let monthSalesBdt = 0;
  let todayOrderCount = 0;
  let pendingOrdersCount = 0;
  let processingOrdersCount = 0;
  let pendingManualOrders = 0;

  for (const ord of orders) {
    if (ord.status === 'Pending') {
      pendingOrdersCount += 1;
      if (isManualPaymentOrder(ord)) pendingManualOrders += 1;
    } else if (ord.status === 'Processing' || ord.status === 'Paid') {
      processingOrdersCount += 1;
    }

    if (ord.status === 'Cancelled' || ord.status === 'Failed') continue;

    if (ord.createdAtMs >= startOfToday) {
      todaySalesBdt += ord.amountBdt;
      todayOrderCount += 1;
    }
    if (ord.createdAtMs >= startOfWeek) {
      weekSalesBdt += ord.amountBdt;
    }
    if (ord.createdAtMs >= startOfMonth) {
      monthSalesBdt += ord.amountBdt;
    }
  }

  const pendingDeposits = deposits.filter((d) => d.status === 'Pending').length;
  const openTicketsCount = tickets.filter((t) => t.status !== 'Resolved').length;
  const pendingRefundsCount = refunds.filter((r) => r.status === 'Pending').length;

  return {
    todaySalesBdt,
    weekSalesBdt,
    monthSalesBdt,
    todayOrderCount,
    pendingOrdersCount,
    processingOrdersCount,
    totalUsersCount: users.length,
    pendingPaymentsCount: pendingManualOrders + pendingDeposits,
    openTicketsCount,
    pendingRefundsCount,
  };
}

export function filterAdminRefunds(
  refunds: RefundRequest[],
  statusFilter: 'all' | RefundStatus,
  searchQuery: string
): RefundRequest[] {
  const q = searchQuery.trim().toLowerCase();
  return refunds.filter((ref) => {
    if (statusFilter !== 'all' && ref.status !== statusFilter) {
      return false;
    }
    if (!q) return true;
    return (
      ref.requestNumber.toLowerCase().includes(q) ||
      ref.orderNumber.toLowerCase().includes(q) ||
      ref.customerName.toLowerCase().includes(q) ||
      (ref.userEmail ?? '').toLowerCase().includes(q) ||
      ref.productTitle.toLowerCase().includes(q) ||
      ref.reason.toLowerCase().includes(q)
    );
  });
}

export function validateAdminRefundNote(note: string): ValidationResult {
  if (note.trim().length > 500) {
    return {
      valid: false,
      error: 'Admin note cannot exceed 500 characters.',
    };
  }
  return { valid: true };
}

function toDateKey(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function buildDailySalesSeries(
  orders: OrderRecord[],
  days = 7,
  nowMs = Date.now()
): DailySalesPoint[] {
  const safeDays = Math.max(1, Math.min(30, Math.floor(days)));
  const now = new Date(nowMs);
  const todayMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();

  const buckets = new Map<string, DailySalesPoint>();
  const orderedKeys: string[] = [];

  for (let i = safeDays - 1; i >= 0; i -= 1) {
    const dayTs = todayMidnight - i * 24 * 60 * 60 * 1000;
    const key = toDateKey(dayTs);
    const d = new Date(dayTs);
    const label = d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
    orderedKeys.push(key);
    buckets.set(key, {
      dateKey: key,
      label,
      salesBdt: 0,
      orderCount: 0,
    });
  }

  for (const ord of orders) {
    if (ord.status === 'Cancelled' || ord.status === 'Failed') continue;
    const key = toDateKey(ord.createdAtMs);
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.salesBdt += ord.amountBdt;
      bucket.orderCount += 1;
    }
  }

  return orderedKeys.map((k) => buckets.get(k)!);
}

export const DEFAULT_ADMIN_ORDER_FILTERS: AdminOrderFilterCriteria = {
  status: 'all',
  productId: 'all',
  datePreset: 'all',
  customStartDate: '',
  customEndDate: '',
  paymentMethod: 'all',
  searchQuery: '',
  sortBy: 'newest',
};

export function buildRefundedOrderIdSet(refunds: RefundRequest[]): Set<string> {
  const set = new Set<string>();
  for (const r of refunds) {
    if (r.status === 'Approved' && r.orderId) {
      set.add(r.orderId);
    }
  }
  return set;
}

export function resolveEffectiveOrderStatus(
  order: Pick<OrderRecord, 'id' | 'status'>,
  refundedOrderIds: Set<string>
): EffectiveOrderStatus {
  if (refundedOrderIds.has(order.id)) {
    return 'Refunded';
  }
  return order.status;
}

export function computeOrderStatusCounts(
  orders: OrderRecord[],
  refundedOrderIds: Set<string> = new Set()
): Record<OrderStatusFilter, number> {
  const map: Record<OrderStatusFilter, number> = {
    all: orders.length,
    Pending: 0,
    Paid: 0,
    Processing: 0,
    Completed: 0,
    Failed: 0,
    Cancelled: 0,
    Refunded: 0,
  };
  for (const ord of orders) {
    const eff = resolveEffectiveOrderStatus(ord, refundedOrderIds);
    map[eff] = (map[eff] ?? 0) + 1;
  }
  return map;
}

export function extractOrderGameOptions(
  orders: OrderRecord[],
  catalogProducts: TopupProduct[] = []
): Array<{ id: string; title: string }> {
  const byId = new Map<string, string>();
  for (const prod of catalogProducts) {
    if (prod.id && prod.title) {
      byId.set(prod.id, prod.title);
    }
  }
  for (const ord of orders) {
    const key = ord.productId?.trim() || ord.productTitle?.trim();
    if (key && !byId.has(key)) {
      byId.set(key, ord.productTitle?.trim() || key);
    }
  }
  return Array.from(byId.entries())
    .map(([id, title]) => ({ id, title }))
    .sort((a, b) => a.title.localeCompare(b.title));
}

function parseLocalDateStartMs(yyyyMmDd: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(yyyyMmDd.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(year, month - 1, day, 0, 0, 0, 0);
  return Number.isNaN(dt.getTime()) ? null : dt.getTime();
}

function parseLocalDateEndMs(yyyyMmDd: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(yyyyMmDd.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(year, month - 1, day, 23, 59, 59, 999);
  return Number.isNaN(dt.getTime()) ? null : dt.getTime();
}

export function parseLocalDateRangeBounds(
  datePreset: OrderDateRangePreset,
  customStartDate = '',
  customEndDate = '',
  nowMs = Date.now()
): { startMs: number | null; endMs: number | null } {
  if (datePreset === 'all') {
    return { startMs: null, endMs: null };
  }
  const now = new Date(nowMs);
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    0,
    0,
    0,
    0
  ).getTime();
  const endOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    23,
    59,
    59,
    999
  ).getTime();

  if (datePreset === 'today') {
    return { startMs: startOfToday, endMs: endOfToday };
  }
  if (datePreset === 'last7') {
    return {
      startMs: startOfToday - 6 * 24 * 60 * 60 * 1000,
      endMs: endOfToday,
    };
  }
  if (datePreset === 'month') {
    const startOfMonth = new Date(
      now.getFullYear(),
      now.getMonth(),
      1,
      0,
      0,
      0,
      0
    ).getTime();
    return { startMs: startOfMonth, endMs: endOfToday };
  }
  return {
    startMs: customStartDate ? parseLocalDateStartMs(customStartDate) : null,
    endMs: customEndDate ? parseLocalDateEndMs(customEndDate) : null,
  };
}

export function countActiveOrderFilters(
  filters: AdminOrderFilterCriteria
): number {
  let count = 0;
  if (filters.status !== 'all') count += 1;
  if (filters.productId !== 'all') count += 1;
  if (filters.datePreset !== 'all') count += 1;
  if (filters.paymentMethod !== 'all') count += 1;
  if (filters.searchQuery.trim() !== '') count += 1;
  if (filters.sortBy !== 'newest') count += 1;
  return count;
}

export function filterAndSortAdminOrders(
  orders: OrderRecord[],
  filters: AdminOrderFilterCriteria,
  refundedOrderIds: Set<string> = new Set(),
  nowMs = Date.now()
): OrderRecord[] {
  const q = filters.searchQuery.trim().toLowerCase();
  const { startMs, endMs } = parseLocalDateRangeBounds(
    filters.datePreset,
    filters.customStartDate,
    filters.customEndDate,
    nowMs
  );

  const matched = orders.filter((ord) => {
    if (filters.status !== 'all') {
      const effectiveStatus = resolveEffectiveOrderStatus(ord, refundedOrderIds);
      if (effectiveStatus !== filters.status) {
        return false;
      }
    }

    if (filters.productId !== 'all') {
      const matchesProduct =
        ord.productId === filters.productId ||
        ord.productTitle === filters.productId;
      if (!matchesProduct) {
        return false;
      }
    }

    if (
      filters.paymentMethod !== 'all' &&
      ord.paymentMethod !== filters.paymentMethod
    ) {
      return false;
    }

    if (startMs !== null && ord.createdAtMs < startMs) {
      return false;
    }
    if (endMs !== null && ord.createdAtMs > endMs) {
      return false;
    }

    if (q) {
      const hitsSearch =
        ord.playerUid.toLowerCase().includes(q) ||
        ord.trxId.toLowerCase().includes(q) ||
        (ord.paymentTxnId ?? '').toLowerCase().includes(q) ||
        (ord.userEmail ?? '').toLowerCase().includes(q) ||
        ord.orderNumber.toLowerCase().includes(q) ||
        ord.customerName.toLowerCase().includes(q) ||
        ord.productTitle.toLowerCase().includes(q);
      if (!hitsSearch) {
        return false;
      }
    }

    return true;
  });

  return [...matched].sort((a, b) => {
    if (filters.sortBy === 'oldest') {
      return a.createdAtMs - b.createdAtMs;
    }
    if (filters.sortBy === 'highest_amount') {
      const amtDiff = b.amountBdt - a.amountBdt;
      if (amtDiff !== 0) return amtDiff;
      return b.createdAtMs - a.createdAtMs;
    }
    return b.createdAtMs - a.createdAtMs;
  });
}

export interface PaginatedResult<T> {
  items: T[];
  totalItems: number;
  totalPages: number;
  currentPage: number;
  startItem: number;
  endItem: number;
}

export function paginateItems<T>(
  items: T[],
  requestedPage: number,
  pageSize: number
): PaginatedResult<T> {
  const safePageSize = Math.max(1, Math.floor(pageSize));
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
  const currentPage = Math.max(1, Math.min(totalPages, Math.floor(requestedPage)));
  const startIdx = (currentPage - 1) * safePageSize;
  const sliced = items.slice(startIdx, startIdx + safePageSize);
  return {
    items: sliced,
    totalItems,
    totalPages,
    currentPage,
    startItem: totalItems === 0 ? 0 : startIdx + 1,
    endItem: totalItems === 0 ? 0 : Math.min(totalItems, startIdx + sliced.length),
  };
}

export function filterAdminOrders(
  orders: OrderRecord[],
  statusFilter: 'all' | OrderStatus,
  searchQuery: string
): OrderRecord[] {
  const q = searchQuery.trim().toLowerCase();
  return orders.filter((ord) => {
    if (statusFilter !== 'all' && ord.status !== statusFilter) {
      return false;
    }
    if (!q) return true;
    return (
      ord.orderNumber.toLowerCase().includes(q) ||
      ord.playerUid.toLowerCase().includes(q) ||
      ord.trxId.toLowerCase().includes(q) ||
      (ord.paymentTxnId ?? '').toLowerCase().includes(q) ||
      (ord.userEmail ?? '').toLowerCase().includes(q) ||
      ord.customerName.toLowerCase().includes(q) ||
      ord.productTitle.toLowerCase().includes(q)
    );
  });
}

export function filterAdminUsers(
  users: UserProfile[],
  searchQuery: string
): UserProfile[] {
  const q = searchQuery.trim().toLowerCase();
  if (!q) return users;
  return users.filter((u) => {
    const displayEmail = (u.email.trim() || 'No Email (Google)');
    const normalized =
      displayEmail.toLowerCase() === ['user', 'jolditopup.com'].join('@')
        ? 'no email (google)'
        : displayEmail.toLowerCase();
    return (
      u.displayName.toLowerCase().includes(q) ||
      normalized.includes(q) ||
      (u.phone ?? '').toLowerCase().includes(q) ||
      u.uid.toLowerCase().includes(q)
    );
  });
}

export function validateAdminGameInput(
  title: string,
  categoryLabel: string,
  imageUrl: string
): ValidationResult {
  if (title.trim().length < 2 || title.trim().length > 100) {
    return { valid: false, error: 'Game name must be 2–100 characters.' };
  }
  if (categoryLabel.trim().length < 2 || categoryLabel.trim().length > 60) {
    return { valid: false, error: 'Category label must be 2–60 characters.' };
  }
  const url = imageUrl.trim();
  if (url.length > 0 && !isSafeHttpOrRelativeUrl(url, false)) {
    return {
      valid: false,
      error: 'Image URL must start with https://, http://, or /.',
    };
  }
  return { valid: true };
}

export function validateAdminPackageInput(
  label: string,
  priceBdt: number,
  unitAmount: string,
  imageUrl = ''
): ValidationResult {
  if (label.trim().length < 2 || label.trim().length > 100) {
    return { valid: false, error: 'Package amount/name must be 2–100 characters.' };
  }
  if (!Number.isFinite(priceBdt) || priceBdt <= 0 || priceBdt > 200000) {
    return { valid: false, error: 'Price must be between ৳1 and ৳200,000.' };
  }
  if (unitAmount.trim().length > 60) {
    return {
      valid: false,
      error: 'Unit amount cannot exceed 60 characters.',
    };
  }
  const url = imageUrl.trim();
  if (url.length > 0 && !isSafeHttpOrRelativeUrl(url, false)) {
    return {
      valid: false,
      error: 'Package Image URL must start with https://, http://, or /.',
    };
  }
  return { valid: true };
}

export function applyWalletAdjustment(
  currentBalance: number,
  mode: 'add' | 'subtract',
  amount: number
): number {
  const safeAmt = Math.max(0, Math.round(amount));
  if (mode === 'add') {
    return Math.min(500000, currentBalance + safeAmt);
  }
  return Math.max(0, currentBalance - safeAmt);
}

export function validateWalletAdjustment(
  currentBalance: number,
  mode: 'add' | 'subtract',
  amount: number
): ValidationResult {
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000) {
    return { valid: false, error: 'Enter an amount between ৳1 and ৳100,000.' };
  }
  if (mode === 'subtract' && amount > currentBalance) {
    return {
      valid: false,
      error: `Cannot subtract ৳${amount} from balance ৳${currentBalance}.`,
    };
  }
  return { valid: true };
}

export function validateMfsChannelUpdate(
  merchantNumber: string,
  accountType: string
): ValidationResult {
  if (merchantNumber.trim().length < 6 || merchantNumber.trim().length > 24) {
    return {
      valid: false,
      error: 'Payment number must be 6–24 characters.',
    };
  }
  if (accountType.trim().length < 2 || accountType.trim().length > 60) {
    return { valid: false, error: 'Account type label is required.' };
  }
  return { valid: true };
}

export function validateAdminTicketReply(reply: string): ValidationResult {
  const clean = reply.trim();
  if (clean.length < 2) {
    return { valid: false, error: 'Reply must be at least 2 characters.' };
  }
  if (clean.length > 1000) {
    return { valid: false, error: 'Reply cannot exceed 1000 characters.' };
  }
  return { valid: true };
}

export function getVisibleStorefrontProducts(
  products: TopupProduct[]
): TopupProduct[] {
  return products
    .filter((product) => product.isActive !== false)
    .map((product) => ({
      ...product,
      packages: product.packages.filter((pkg) => pkg.isActive !== false),
    }))
    .filter((product) => product.packages.length > 0);
}

export function getFirstSelectablePackage(
  product: TopupProduct
): TopupPackage | undefined {
  return (
    product.packages.find((p) => p.popular && p.inStock !== false) ??
    product.packages.find((p) => p.inStock !== false) ??
    product.packages[0]
  );
}

export function slugifyTitle(title: string): string {
  const base = title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || `game-${Date.now()}`;
}

export function slugifyCategoryName(name: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  if (!base || base === 'all') {
    return base === 'all' ? 'category-all' : '';
  }
  return base;
}

export function normalizeCategoriesRtdb(
  raw: unknown,
  exists: boolean,
  fallback: StoreCategory[]
): StoreCategory[] {
  const cloneFallback = () =>
    [...fallback]
      .filter((c) => c.slug.toLowerCase() !== 'all' && c.id.toLowerCase() !== 'all')
      .map((c, idx) => ({
        ...c,
        order: Number.isFinite(c.order) ? c.order : idx,
        isActive: c.isActive !== false,
      }))
      .sort((a, b) => a.order - b.order);

  if (!exists || raw === null || raw === undefined) {
    return cloneFallback();
  }

  const rawList = Array.isArray(raw)
    ? raw
    : typeof raw === 'object'
      ? Object.entries(raw as Record<string, unknown>).map(([key, val]) =>
          val && typeof val === 'object'
            ? { id: key, ...(val as Record<string, unknown>) }
            : val
        )
      : [];

  const parsed: StoreCategory[] = [];
  const seenSlugs = new Set<string>();

  rawList.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const obj = item as Record<string, unknown>;
    const rawName = typeof obj.name === 'string' ? obj.name.trim().slice(0, 60) : '';
    if (!rawName || rawName.toLowerCase() === 'all services') return;

    const rawSlugInput =
      typeof obj.slug === 'string' && obj.slug.trim()
        ? obj.slug.trim()
        : typeof obj.id === 'string' && obj.id.trim()
          ? obj.id.trim()
          : rawName;
    const cleanSlug = rawSlugInput
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64);

    if (!cleanSlug || cleanSlug === 'all' || seenSlugs.has(cleanSlug)) return;
    seenSlugs.add(cleanSlug);

    const id =
      typeof obj.id === 'string' &&
      obj.id.trim() &&
      obj.id.trim().toLowerCase() !== 'all'
        ? obj.id.trim().slice(0, 64)
        : cleanSlug;

    const sectionTitle =
      typeof obj.sectionTitle === 'string' && obj.sectionTitle.trim()
        ? obj.sectionTitle.trim().slice(0, 80)
        : rawName;

    const icon =
      typeof obj.icon === 'string' && obj.icon.trim()
        ? obj.icon.trim().slice(0, 24)
        : undefined;

    const orderNum = Number(obj.order);
    const order = Number.isFinite(orderNum) ? Math.round(orderNum) : idx;

    parsed.push({
      id,
      name: rawName,
      slug: cleanSlug,
      sectionTitle,
      icon,
      order,
      isActive: obj.isActive !== false,
    });
  });

  if (parsed.length === 0) {
    return cloneFallback();
  }

  return parsed.sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order;
    return a.name.localeCompare(b.name);
  });
}

export function getVisibleCategoriesForStorefront(
  categories: StoreCategory[]
): StoreCategory[] {
  return [...categories]
    .filter(
      (c) =>
        c.isActive !== false &&
        c.slug.trim().toLowerCase() !== 'all' &&
        c.id.trim().toLowerCase() !== 'all'
    )
    .sort((a, b) => {
      const orderDiff = (a.order ?? 999) - (b.order ?? 999);
      if (orderDiff !== 0) return orderDiff;
      return a.name.localeCompare(b.name);
    });
}

export function validateCategoryInput(
  input: { name: string; slug: string; order: number; icon?: string },
  existing: StoreCategory[],
  editingId?: string | null
): ValidationResult {
  const cleanName = (input.name || '').trim();
  if (cleanName.length < 2 || cleanName.length > 60) {
    return {
      valid: false,
      error: 'Category name must be between 2 and 60 characters.',
    };
  }
  if (cleanName.toLowerCase() === 'all services' || cleanName.toLowerCase() === 'all') {
    return {
      valid: false,
      error: '"All Services" is reserved as the fixed default tab.',
    };
  }

  const rawSlug = (input.slug || '').trim() || slugifyCategoryName(cleanName);
  const cleanSlug = rawSlug
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');

  if (cleanSlug.length < 2 || cleanSlug.length > 64) {
    return {
      valid: false,
      error: 'Slug/ID must be 2–64 lowercase letters, numbers, or hyphens.',
    };
  }
  if (cleanSlug === 'all') {
    return {
      valid: false,
      error: 'Slug "all" is reserved for the static All Services button.',
    };
  }

  const otherCategories = existing.filter((c) => c.id !== editingId);
  if (
    otherCategories.some(
      (c) =>
        c.slug.toLowerCase() === cleanSlug || c.id.toLowerCase() === cleanSlug
    )
  ) {
    return {
      valid: false,
      error: `Slug "${cleanSlug}" already exists. Choose a unique Slug/ID.`,
    };
  }
  if (
    otherCategories.some(
      (c) => c.name.trim().toLowerCase() === cleanName.toLowerCase()
    )
  ) {
    return {
      valid: false,
      error: `Category "${cleanName}" already exists.`,
    };
  }

  if (!Number.isFinite(input.order) || input.order < 0 || input.order > 9999) {
    return {
      valid: false,
      error: 'Display order must be a whole number between 0 and 9999.',
    };
  }

  if ((input.icon || '').trim().length > 24) {
    return {
      valid: false,
      error: 'Icon text/emoji cannot exceed 24 characters.',
    };
  }

  return { valid: true };
}

export function serializeCategoriesForRtdb(
  categories: StoreCategory[]
): Record<string, unknown>[] {
  return [...categories]
    .filter(
      (c) =>
        c.name.trim().length > 0 &&
        c.slug.trim().toLowerCase() !== 'all' &&
        c.id.trim().toLowerCase() !== 'all'
    )
    .sort((a, b) => (a.order ?? 999) - (b.order ?? 999))
    .map((c, idx) => {
      const cleanSlug =
        c.slug
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9_-]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 64) || `cat-${idx + 1}`;
      const cleanName = c.name.trim().slice(0, 60);
      const item: Record<string, unknown> = {
        id: (c.id || cleanSlug).trim().slice(0, 64),
        name: cleanName,
        slug: cleanSlug,
        sectionTitle: (c.sectionTitle || cleanName).trim().slice(0, 80),
        order: Number.isFinite(c.order) ? Math.round(c.order) : idx,
        isActive: c.isActive !== false,
      };
      if (c.icon?.trim()) {
        item.icon = c.icon.trim().slice(0, 24);
      }
      return item;
    });
}

function normalizeFooterLinks(
  raw: unknown,
  fallback: FooterLink[]
): FooterLink[] {
  if (!raw) return fallback;
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === 'object'
      ? Object.values(raw as Record<string, unknown>)
      : [];
  const parsed: FooterLink[] = [];
  list.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const obj = item as Record<string, unknown>;
    const label = typeof obj.label === 'string' ? obj.label.trim().slice(0, 80) : '';
    const target = typeof obj.target === 'string' ? obj.target.trim().slice(0, 500) : '';
    if (!label || !target || !isSafeHttpOrRelativeUrl(target, true)) return;
    parsed.push({
      id:
        typeof obj.id === 'string' && obj.id.trim()
          ? obj.id.trim().slice(0, 40)
          : `link-${idx + 1}`,
      label,
      target,
    });
  });
  return parsed.slice(0, 12);
}

export function normalizeSiteSettings(
  raw: unknown,
  defaults: SiteSettings
): SiteSettings {
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }
  const obj = raw as Record<string, unknown>;
  const rawTitle = typeof obj.siteTitle === 'string' ? obj.siteTitle.trim() : '';
  const siteTitle =
    rawTitle.length >= 2 ? rawTitle.slice(0, 100) : defaults.siteTitle;

  const rawLogo = typeof obj.logoUrl === 'string' ? obj.logoUrl.trim() : '';
  const logoUrl =
    rawLogo && isSafeHttpOrRelativeUrl(rawLogo, false) ? rawLogo : (defaults.logoUrl || '');

  const rawFavicon =
    typeof obj.faviconUrl === 'string' ? obj.faviconUrl.trim() : '';
  const faviconUrl =
    rawFavicon && isSafeHttpOrRelativeUrl(rawFavicon, false) ? rawFavicon : '';

  let banners: HeroSlide[] = defaults.banners;
  if (obj.bannersEmpty === true) {
    banners = [];
  } else if ('banners' in obj) {
    if (obj.banners === null || (Array.isArray(obj.banners) && obj.banners.length === 0)) {
      banners = [];
    } else if (Array.isArray(obj.banners) || typeof obj.banners === 'object') {
      const list = Array.isArray(obj.banners)
        ? obj.banners
        : Object.values(obj.banners as Record<string, unknown>);
      banners = list
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item, idx) => {
          const img = typeof item.imageUrl === 'string' ? item.imageUrl.trim() : '';
          const link =
            typeof item.redirectLink === 'string' ? item.redirectLink.trim() : '';
          const slide: HeroSlide = {
            id:
              typeof item.id === 'string' && item.id.trim()
                ? item.id.trim()
                : `banner-${idx + 1}`,
            imageUrl: isSafeHttpOrRelativeUrl(img, false) ? img : '',
            redirectLink:
              link && isSafeHttpOrRelativeUrl(link, true) ? link : undefined,
            eyebrow:
              typeof item.eyebrow === 'string' && item.eyebrow.trim()
                ? item.eyebrow.trim()
                : undefined,
            title:
              typeof item.title === 'string' && item.title.trim()
                ? item.title.trim()
                : undefined,
            subtitle:
              typeof item.subtitle === 'string' && item.subtitle.trim()
                ? item.subtitle.trim()
                : undefined,
            ctaLabel:
              typeof item.ctaLabel === 'string' && item.ctaLabel.trim()
                ? item.ctaLabel.trim()
                : undefined,
            targetProductId:
              typeof item.targetProductId === 'string' && item.targetProductId.trim()
                ? item.targetProductId.trim()
                : undefined,
          };
          return slide;
        })
        .filter((s) => s.imageUrl.length > 0);
    }
  }

  let noticeBar: NoticeBarSettings = defaults.noticeBar || DEFAULT_NOTICE_BAR;
  if (obj.noticeBar && typeof obj.noticeBar === 'object') {
    const nb = obj.noticeBar as Record<string, unknown>;
    const isEnabled = typeof nb.isEnabled === 'boolean' ? nb.isEnabled : true;
    const text =
      typeof nb.text === 'string'
        ? nb.text.trim().slice(0, 500)
        : defaults.noticeBar?.text || DEFAULT_NOTICE_TEXT;
    noticeBar = { isEnabled, text };
  }

  let popup: PopupSettings = defaults.popup || DEFAULT_POPUP_SETTINGS;
  if (obj.popup && typeof obj.popup === 'object') {
    const p = obj.popup as Record<string, unknown>;
    const img = typeof p.imageUrl === 'string' ? p.imageUrl.trim() : '';
    const ctaLink = typeof p.ctaLink === 'string' ? p.ctaLink.trim() : '';
    popup = {
      isEnabled: typeof p.isEnabled === 'boolean' ? p.isEnabled : false,
      title:
        typeof p.title === 'string' && p.title.trim()
          ? p.title.trim().slice(0, 120)
          : DEFAULT_POPUP_SETTINGS.title,
      message:
        typeof p.message === 'string' && p.message.trim()
          ? p.message.trim().slice(0, 1000)
          : DEFAULT_POPUP_SETTINGS.message,
      imageUrl: img && isSafeHttpOrRelativeUrl(img, false) ? img : '',
      ctaLabel:
        typeof p.ctaLabel === 'string' ? p.ctaLabel.trim().slice(0, 50) : '',
      ctaLink:
        ctaLink && isSafeHttpOrRelativeUrl(ctaLink, true) ? ctaLink : '',
    };
  }

  let footer: FooterSettings = defaults.footer || DEFAULT_FOOTER_SETTINGS;
  if (obj.footer && typeof obj.footer === 'object') {
    const f = obj.footer as Record<string, unknown>;
    const hasPopular = 'popularLinks' in f;
    const hasSupport = 'supportLinks' in f;
    footer = {
      siteDescription:
        typeof f.siteDescription === 'string' && f.siteDescription.trim()
          ? f.siteDescription.trim().slice(0, 500)
          : DEFAULT_FOOTER_SETTINGS.siteDescription,
      banglaNote:
        typeof f.banglaNote === 'string'
          ? f.banglaNote.trim().slice(0, 300)
          : DEFAULT_FOOTER_SETTINGS.banglaNote,
      popularLinks: hasPopular
        ? normalizeFooterLinks(f.popularLinks, [])
        : DEFAULT_FOOTER_SETTINGS.popularLinks,
      supportLinks: hasSupport
        ? normalizeFooterLinks(f.supportLinks, [])
        : DEFAULT_FOOTER_SETTINGS.supportLinks,
      helplineNumber:
        typeof f.helplineNumber === 'string'
          ? f.helplineNumber.trim().slice(0, 60)
          : DEFAULT_FOOTER_SETTINGS.helplineNumber,
      helplineTime:
        typeof f.helplineTime === 'string'
          ? f.helplineTime.trim().slice(0, 120)
          : DEFAULT_FOOTER_SETTINGS.helplineTime,
      copyrightText:
        typeof f.copyrightText === 'string' && f.copyrightText.trim()
          ? f.copyrightText.trim().slice(0, 140)
          : DEFAULT_FOOTER_SETTINGS.copyrightText,
    };
  }

  let support: SupportSettings = defaults.support || DEFAULT_SUPPORT_SETTINGS;
  if (obj.support && typeof obj.support === 'object') {
    const s = obj.support as Record<string, unknown>;
    const rawCats = Array.isArray(s.ticketCategories)
      ? s.ticketCategories
      : s.ticketCategories && typeof s.ticketCategories === 'object'
        ? Object.values(s.ticketCategories as Record<string, unknown>)
        : DEFAULT_SUPPORT_SETTINGS.ticketCategories;
    const cats = rawCats
      .map((c) => String(c ?? '').trim().slice(0, 50))
      .filter(Boolean)
      .slice(0, 10);
    const tg = typeof s.telegramUrl === 'string' ? s.telegramUrl.trim() : '';
    const rawWhatsapp =
      typeof s.whatsapp === 'string'
        ? s.whatsapp.trim().slice(0, 30)
        : typeof s.whatsappNumber === 'string'
          ? s.whatsappNumber.trim().slice(0, 30)
          : DEFAULT_SUPPORT_SETTINGS.whatsappNumber;
    support = {
      whatsappNumber: rawWhatsapp,
      whatsappHours:
        typeof s.whatsappHours === 'string'
          ? s.whatsappHours.trim().slice(0, 60)
          : DEFAULT_SUPPORT_SETTINGS.whatsappHours,
      telegramUrl:
        tg && isSafeHttpOrRelativeUrl(tg, false)
          ? tg
          : DEFAULT_SUPPORT_SETTINGS.telegramUrl,
      supportEmail:
        typeof s.supportEmail === 'string'
          ? s.supportEmail.trim().slice(0, 120)
          : DEFAULT_SUPPORT_SETTINGS.supportEmail,
      ticketCategories:
        cats.length > 0 ? cats : DEFAULT_SUPPORT_SETTINGS.ticketCategories,
      ticketsEnabled:
        typeof s.ticketsEnabled === 'boolean' ? s.ticketsEnabled : true,
    };
  }

  let paymentGateways: AutomatedGatewaySettings =
    defaults.paymentGateways || DEFAULT_PAYMENT_GATEWAY_CONFIG;
  const rawAutomated =
    obj.automatedGateways && typeof obj.automatedGateways === 'object' && !Array.isArray(obj.automatedGateways)
      ? obj.automatedGateways
      : obj.paymentGateways && typeof obj.paymentGateways === 'object' && !Array.isArray(obj.paymentGateways)
        ? obj.paymentGateways
        : null;
  if (rawAutomated) {
    const pg = rawAutomated as Record<string, unknown>;
    paymentGateways = {
      emonpayEnabled:
        pg.emonpayEnabled === true || pg.emonpayEnabled === 'true',
      sslcommerzEnabled: Boolean(pg.sslcommerzEnabled),
      sslcommerzSandbox:
        typeof pg.sslcommerzSandbox === 'boolean' ? pg.sslcommerzSandbox : true,
      sslcommerzStoreId:
        typeof pg.sslcommerzStoreId === 'string'
          ? pg.sslcommerzStoreId.trim().slice(0, 80)
          : '',
      sslcommerzConfigured: Boolean(pg.sslcommerzConfigured),
      bkashApiEnabled: Boolean(pg.bkashApiEnabled),
      bkashUsername:
        typeof pg.bkashUsername === 'string'
          ? pg.bkashUsername.trim().slice(0, 80)
          : '',
      bkashConfigured: Boolean(pg.bkashConfigured),
      nagadApiEnabled: Boolean(pg.nagadApiEnabled),
      nagadMerchantId:
        typeof pg.nagadMerchantId === 'string'
          ? pg.nagadMerchantId.trim().slice(0, 80)
          : '',
      nagadConfigured: Boolean(pg.nagadConfigured),
      gatewayNotice:
        typeof pg.gatewayNotice === 'string'
          ? pg.gatewayNotice.trim().slice(0, 240)
          : DEFAULT_PAYMENT_GATEWAY_CONFIG.gatewayNotice,
    };
  }

  let general: GeneralSettings = defaults.general || DEFAULT_GENERAL_SETTINGS;
  if (obj.general && typeof obj.general === 'object') {
    const g = obj.general as Record<string, unknown>;
    const rawFb = typeof g.facebookUrl === 'string' ? g.facebookUrl.trim() : '';
    const rawTg = typeof g.telegramUrl === 'string' ? g.telegramUrl.trim() : '';
    const minOrderRaw = Number(g.minOrderAmountBdt);
    const minWalletRaw = Number(g.minWalletDepositBdt);

    const parsedBadges: Record<string, GameBadgeType> = {};
    if (g.gameBadges && typeof g.gameBadges === 'object') {
      Object.entries(g.gameBadges as Record<string, unknown>).forEach(([key, val]) => {
        const cleanKey = key.trim().slice(0, 64);
        if (!cleanKey) return;
        if (val === 'hot' || val === 'new' || val === 'none') {
          parsedBadges[cleanKey] = val;
        }
      });
    } else {
      Object.assign(parsedBadges, DEFAULT_GENERAL_SETTINGS.gameBadges);
    }

    general = {
      heroTitle:
        typeof g.heroTitle === 'string'
          ? g.heroTitle.trim().slice(0, 120)
          : DEFAULT_GENERAL_SETTINGS.heroTitle,
      heroSubtitle:
        typeof g.heroSubtitle === 'string'
          ? g.heroSubtitle.trim().slice(0, 300)
          : DEFAULT_GENERAL_SETTINGS.heroSubtitle,
      heroCtaLabel:
        typeof g.heroCtaLabel === 'string'
          ? g.heroCtaLabel.trim().slice(0, 60)
          : DEFAULT_GENERAL_SETTINGS.heroCtaLabel,
      checkoutInstructions:
        typeof g.checkoutInstructions === 'string' && g.checkoutInstructions.trim()
          ? g.checkoutInstructions.trim().slice(0, 500)
          : DEFAULT_GENERAL_SETTINGS.checkoutInstructions,
      orderSuccessMessage:
        typeof g.orderSuccessMessage === 'string' && g.orderSuccessMessage.trim()
          ? g.orderSuccessMessage.trim().slice(0, 240)
          : DEFAULT_GENERAL_SETTINGS.orderSuccessMessage,
      orderErrorMessage:
        typeof g.orderErrorMessage === 'string' && g.orderErrorMessage.trim()
          ? g.orderErrorMessage.trim().slice(0, 240)
          : DEFAULT_GENERAL_SETTINGS.orderErrorMessage,
      facebookUrl:
        rawFb === ''
          ? ''
          : isSafeHttpOrRelativeUrl(rawFb, false)
            ? rawFb
            : DEFAULT_GENERAL_SETTINGS.facebookUrl,
      whatsappNumber:
        typeof g.whatsappNumber === 'string'
          ? g.whatsappNumber.trim().slice(0, 30)
          : DEFAULT_GENERAL_SETTINGS.whatsappNumber,
      telegramUrl:
        rawTg === ''
          ? ''
          : isSafeHttpOrRelativeUrl(rawTg, false)
            ? rawTg
            : DEFAULT_GENERAL_SETTINGS.telegramUrl,
      minOrderAmountBdt:
        Number.isFinite(minOrderRaw) && minOrderRaw >= 1 && minOrderRaw <= 50000
          ? Math.round(minOrderRaw)
          : DEFAULT_GENERAL_SETTINGS.minOrderAmountBdt,
      minWalletDepositBdt:
        Number.isFinite(minWalletRaw) && minWalletRaw >= 1 && minWalletRaw <= 50000
          ? Math.round(minWalletRaw)
          : DEFAULT_GENERAL_SETTINGS.minWalletDepositBdt,
      showGameBadges:
        typeof g.showGameBadges === 'boolean' ? g.showGameBadges : true,
      gameBadges: parsedBadges,
    };
  }

  const maintenance = normalizeMaintenanceSettings(
    obj.maintenance,
    defaults.maintenance ?? DEFAULT_MAINTENANCE_SETTINGS
  );

  const policies = normalizePoliciesSettings(
    obj.policies,
    defaults.policies ?? DEFAULT_POLICY_PAGES
  );

  const gameDescription = normalizeGameDescriptionSettings(
    obj.gameDescription,
    defaults.gameDescription ?? DEFAULT_GAME_DESCRIPTION
  );

  const themeColor = normalizeHexColor(
    obj.themeColor,
    defaults.themeColor ?? DEFAULT_THEME_COLOR
  );

  const glassEffect = normalizeGlassEffect(
    obj.glassEffect,
    defaults.glassEffect ?? DEFAULT_GLASS_EFFECT
  );

  const seo = normalizeSeoSettings(obj.seo);

  return {
    siteTitle,
    logoUrl,
    faviconUrl,
    banners,
    noticeBar,
    popup,
    footer,
    support,
    paymentGateways,
    general,
    maintenance,
    policies,
    gameDescription,
    themeColor,
    glassEffect,
    seo,
  };
}

export function serializeBannerForRtdb(
  slide: HeroSlide,
  order: number
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    id: slide.id.slice(0, 64),
    imageUrl: slide.imageUrl.trim().slice(0, 2000),
    order,
    createdAtMs: typeof slide.createdAtMs === 'number' ? slide.createdAtMs : Date.now(),
  };
  if (slide.redirectLink?.trim()) {
    payload.redirectLink = slide.redirectLink.trim().slice(0, 1000);
  }
  if (slide.storagePath?.trim()) {
    payload.storagePath = slide.storagePath.trim().slice(0, 300);
  }
  if (slide.eyebrow?.trim()) {
    payload.eyebrow = slide.eyebrow.trim().slice(0, 80);
  }
  if (slide.title?.trim()) {
    payload.title = slide.title.trim().slice(0, 120);
  }
  if (slide.subtitle?.trim()) {
    payload.subtitle = slide.subtitle.trim().slice(0, 260);
  }
  if (slide.ctaLabel?.trim()) {
    payload.ctaLabel = slide.ctaLabel.trim().slice(0, 60);
  }
  if (slide.targetProductId?.trim()) {
    payload.targetProductId = slide.targetProductId.trim().slice(0, 64);
  }
  return payload;
}

export function normalizeRealtimeBanners(raw: unknown): HeroSlide[] {
  if (!raw || typeof raw !== 'object') return [];
  const entries = Array.isArray(raw)
    ? raw.map((item, idx) => [String(idx), item] as const)
    : Object.entries(raw as Record<string, unknown>);

  const list: HeroSlide[] = [];
  for (const [key, value] of entries) {
    if (!value || typeof value !== 'object') continue;
    const item = value as Record<string, unknown>;
    const img = typeof item.imageUrl === 'string' ? item.imageUrl.trim() : '';
    if (!img || !isSafeHttpOrRelativeUrl(img, false)) continue;

    const link =
      typeof item.redirectLink === 'string' ? item.redirectLink.trim() : '';
    list.push({
      id:
        typeof item.id === 'string' && item.id.trim()
          ? item.id.trim()
          : key,
      imageUrl: img,
      redirectLink:
        link && isSafeHttpOrRelativeUrl(link, true) ? link : undefined,
      storagePath:
        typeof item.storagePath === 'string' && item.storagePath.trim()
          ? item.storagePath.trim()
          : undefined,
      order: typeof item.order === 'number' ? item.order : 999,
      createdAtMs:
        typeof item.createdAtMs === 'number' ? item.createdAtMs : undefined,
      eyebrow:
        typeof item.eyebrow === 'string' && item.eyebrow.trim()
          ? item.eyebrow.trim()
          : undefined,
      title:
        typeof item.title === 'string' && item.title.trim()
          ? item.title.trim()
          : undefined,
      subtitle:
        typeof item.subtitle === 'string' && item.subtitle.trim()
          ? item.subtitle.trim()
          : undefined,
      ctaLabel:
        typeof item.ctaLabel === 'string' && item.ctaLabel.trim()
          ? item.ctaLabel.trim()
          : undefined,
      targetProductId:
        typeof item.targetProductId === 'string' && item.targetProductId.trim()
          ? item.targetProductId.trim()
          : undefined,
    });
  }

  return list.sort((a, b) => {
    const orderDiff = (a.order ?? 999) - (b.order ?? 999);
    if (orderDiff !== 0) return orderDiff;
    return (a.createdAtMs ?? 0) - (b.createdAtMs ?? 0);
  });
}

export function normalizeCustomInputFields(raw: unknown): CustomInputField[] {
  if (!raw) return [];
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === 'object' && raw !== null
      ? Object.values(raw as Record<string, unknown>)
      : [];

  const fields: CustomInputField[] = [];
  list.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const obj = item as Record<string, unknown>;
    const label = typeof obj.label === 'string' ? obj.label.trim().slice(0, 80) : '';
    if (!label) return;
    const id =
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.trim().slice(0, 64)
        : `field-${idx + 1}`;
    const type: CustomFieldType =
      obj.type === 'number' || obj.type === 'password' || obj.type === 'radio'
        ? obj.type
        : 'text';
    const required = typeof obj.required === 'boolean' ? obj.required : true;
    const optionsString =
      typeof obj.optionsString === 'string' ? obj.optionsString.trim().slice(0, 300) : undefined;

    fields.push({
      id,
      label,
      type,
      required,
      optionsString,
    });
  });

  return fields;
}

export function normalizeAccountOptionsGroup(
  raw: unknown,
  fallbackGroupLabel = 'Choose an option',
  rawSiblingLabel?: unknown
): AccountOptionGroup | undefined {
  if (!raw) return undefined;

  let enabled = true;
  let groupLabel =
    typeof rawSiblingLabel === 'string' && rawSiblingLabel.trim()
      ? rawSiblingLabel.trim().slice(0, 80)
      : fallbackGroupLabel;
  let rawChoices: unknown[] = [];

  if (Array.isArray(raw)) {
    rawChoices = raw;
  } else if (typeof raw === 'object' && raw !== null) {
    const obj = raw as Record<string, unknown>;
    if ('choices' in obj) {
      if (typeof obj.enabled === 'boolean') {
        enabled = obj.enabled;
      }
      if (typeof obj.groupLabel === 'string' && obj.groupLabel.trim()) {
        groupLabel = obj.groupLabel.trim().slice(0, 80);
      }
      rawChoices = Array.isArray(obj.choices)
        ? obj.choices
        : typeof obj.choices === 'object' && obj.choices !== null
          ? Object.values(obj.choices as Record<string, unknown>)
          : [];
    } else {
      rawChoices = Object.values(obj);
    }
  }

  const choices: AccountOptionChoice[] = [];
  rawChoices.forEach((item, cIdx) => {
    if (!item || typeof item !== 'object') return;
    const cObj = item as Record<string, unknown>;
    const label =
      typeof cObj.label === 'string' ? cObj.label.trim().slice(0, 80) : '';
    if (!label) return;

    const id =
      typeof cObj.id === 'string' && cObj.id.trim()
        ? cObj.id.trim().slice(0, 64)
        : `choice-${cIdx + 1}`;

    const rawFields = Array.isArray(cObj.fields)
      ? cObj.fields
      : typeof cObj.fields === 'object' && cObj.fields !== null
        ? Object.values(cObj.fields as Record<string, unknown>)
        : [];

    const fields: AccountOptionSubField[] = [];
    rawFields.forEach((fItem, fIdx) => {
      if (!fItem || typeof fItem !== 'object') return;
      const fObj = fItem as Record<string, unknown>;
      const fLabel =
        typeof fObj.label === 'string' ? fObj.label.trim().slice(0, 80) : '';
      if (!fLabel) return;
      const fId =
        typeof fObj.id === 'string' && fObj.id.trim()
          ? fObj.id.trim().slice(0, 64)
          : `sf-${fIdx + 1}`;
      const fType: CustomFieldType =
        fObj.type === 'number' || fObj.type === 'password' ? fObj.type : 'text';
      const required = typeof fObj.required === 'boolean' ? fObj.required : true;
      fields.push({
        id: fId,
        label: fLabel,
        type: fType,
        required,
      });
    });

    choices.push({
      id,
      label,
      fields,
    });
  });

  if (choices.length === 0) {
    return undefined;
  }

  return {
    enabled,
    groupLabel,
    choices,
  };
}

export function serializePackagesForRtdb(
  packages: TopupPackage[]
): Record<string, unknown>[] {
  return packages.slice(0, 50).map((pkg, idx) => ({
    id: pkg.id.slice(0, 64),
    label: pkg.label.slice(0, 100),
    priceBdt: Number(pkg.priceBdt),
    unitAmount: (pkg.unitAmount ?? '').slice(0, 60),
    bonus: (pkg.bonus ?? '').slice(0, 60),
    popular: Boolean(pkg.popular),
    isActive: pkg.isActive !== false,
    inStock: pkg.inStock !== false,
    imageUrl: (pkg.imageUrl ?? '').slice(0, 500),
    order:
      typeof pkg.order === 'number' && Number.isFinite(pkg.order)
        ? Math.round(pkg.order)
        : idx,
  }));
}

export function serializeGameForRtdb(
  product: TopupProduct,
  sortOrder: number
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    id: product.id.slice(0, 64),
    slug: product.slug.slice(0, 80),
    title: product.title.slice(0, 100),
    subtitle: (product.subtitle ?? '').slice(0, 200),
    description: (product.description ?? '').trim().slice(0, 15000),
    category: (product.category || 'games').trim().slice(0, 64),
    categoryLabel: product.categoryLabel.slice(0, 60),
    deliverySpeed: product.deliverySpeed.slice(0, 60),
    inputKind: product.inputKind,
    inputLabel: product.inputLabel.slice(0, 80),
    inputPlaceholder: (product.inputPlaceholder ?? '').slice(0, 100),
    secondaryInputLabel: (product.secondaryInputLabel ?? '').slice(0, 80),
    secondaryInputPlaceholder: (product.secondaryInputPlaceholder ?? '').slice(0, 100),
    imageUrl: (product.imageUrl ?? '').slice(0, 500),
    accentFrom: product.accentFrom.slice(0, 24),
    accentTo: product.accentTo.slice(0, 24),
    iconKey: product.iconKey,
    badge: product.badge ?? 'none',
    isActive: product.isActive !== false,
    sortOrder,
    instructions: (product.instructions ?? []).slice(0, 10),
    packages: serializePackagesForRtdb(product.packages),
    updatedAtMs: Date.now(),
  };

  if (product.inputFields && product.inputFields.length > 0) {
    payload.inputFields = product.inputFields.map((f) => ({
      id: f.id.slice(0, 64),
      label: f.label.slice(0, 80),
      type: f.type,
      required: f.required !== false,
      optionsString: (f.optionsString ?? '').slice(0, 300),
    }));
  }

  if (
    product.accountOptions &&
    product.accountOptions.choices &&
    product.accountOptions.choices.length > 0
  ) {
    payload.accountOptions = product.accountOptions.choices.map((choice) => ({
      id: choice.id.slice(0, 64),
      label: choice.label.slice(0, 80),
      fields: (choice.fields ?? []).map((sf) => ({
        id: sf.id.slice(0, 64),
        label: sf.label.slice(0, 80),
        type: sf.type,
        required: sf.required !== false,
      })),
    }));
    payload.accountOptionsGroupLabel = (
      product.accountOptions.groupLabel || 'Select Account Type'
    ).slice(0, 80);
    payload.accountOptionsEnabled = product.accountOptions.enabled !== false;
  }

  return payload;
}

export function normalizeRealtimeGames(raw: unknown): TopupProduct[] {
  if (!raw || typeof raw !== 'object') return [];
  const entries = Array.isArray(raw)
    ? raw.map((item, idx) => [String(idx), item] as const)
    : Object.entries(raw as Record<string, unknown>);

  const list: TopupProduct[] = [];
  for (const [key, value] of entries) {
    if (!value || typeof value !== 'object') continue;
    const data = value as Record<string, unknown>;
    const rawImage =
      typeof data.imageUrl === 'string' ? data.imageUrl.trim() : '';
    const safeImage =
      rawImage && isSafeHttpOrRelativeUrl(rawImage, false) ? rawImage : undefined;

    const rawPackages = Array.isArray(data.packages)
      ? data.packages
      : data.packages && typeof data.packages === 'object'
        ? Object.values(data.packages as Record<string, unknown>)
        : [];

    const packages: TopupPackage[] = rawPackages
      .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
      .map((p, idx) => {
        const rawPkgImg =
          typeof p.imageUrl === 'string' ? p.imageUrl.trim() : '';
        const safePkgImg =
          rawPkgImg && isSafeHttpOrRelativeUrl(rawPkgImg, false)
            ? rawPkgImg
            : undefined;
        const orderNum = Number(p.order);
        return {
          id: String(p.id ?? `pkg-${idx + 1}`),
          label: String(p.label ?? 'Package'),
          priceBdt: Number(p.priceBdt ?? 0),
          unitAmount: p.unitAmount ? String(p.unitAmount) : undefined,
          bonus: p.bonus ? String(p.bonus) : undefined,
          popular: Boolean(p.popular),
          isActive: p.isActive !== false,
          inStock: p.inStock !== false,
          imageUrl: safePkgImg,
          order: Number.isFinite(orderNum) ? Math.round(orderNum) : idx,
        };
      })
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

    const rawInstructions = Array.isArray(data.instructions)
      ? data.instructions
      : data.instructions && typeof data.instructions === 'object'
        ? Object.values(data.instructions as Record<string, unknown>)
        : [];

    const inputFields = normalizeCustomInputFields(data.inputFields);
    const accountOptions = normalizeAccountOptionsGroup(
      data.accountOptions,
      'Select Account Type',
      data.accountOptionsGroupLabel
    );

    const rawDescription =
      typeof data.description === 'string' && data.description.trim()
        ? data.description.trim().slice(0, 15000)
        : undefined;

    list.push({
      id: String(data.id ?? key),
      slug: String(data.slug ?? data.id ?? key),
      title: String(data.title ?? 'Top-Up Service'),
      subtitle: String(data.subtitle ?? ''),
      description: rawDescription,
      category: String(data.category ?? 'games').trim() || 'games',
      categoryLabel: String(data.categoryLabel ?? 'Games'),
      deliverySpeed: String(data.deliverySpeed ?? 'Instant'),
      inputKind: (data.inputKind as TopupProduct['inputKind']) ?? 'uid',
      inputLabel: String(data.inputLabel ?? 'Player UID'),
      inputPlaceholder: String(data.inputPlaceholder ?? 'Enter ID'),
      secondaryInputLabel: data.secondaryInputLabel
        ? String(data.secondaryInputLabel)
        : undefined,
      secondaryInputPlaceholder: data.secondaryInputPlaceholder
        ? String(data.secondaryInputPlaceholder)
        : undefined,
      imageUrl: safeImage,
      accentFrom: String(data.accentFrom ?? '#4f46e5'),
      accentTo: String(data.accentTo ?? '#7c3aed'),
      iconKey: (data.iconKey as TopupProduct['iconKey']) ?? 'gamepad',
      badge:
        data.badge === 'hot' || data.badge === 'new' || data.badge === 'none'
          ? data.badge
          : undefined,
      isActive: data.isActive !== false,
      sortOrder: Number(data.sortOrder ?? 999),
      instructions: rawInstructions.map((s) => String(s)),
      packages,
      inputFields: inputFields.length > 0 ? inputFields : undefined,
      accountOptions,
    });
  }

  return list.sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
}

export function isDeleteConfirmationValid(input: string): boolean {
  return input.trim() === 'DELETE';
}

export function formatClearDataSummary(summary: ClearTransactionalDataSummary): string {
  if (summary.totalDeleted === 0) {
    return 'All transactional collections were already empty (0 documents deleted).';
  }

  const parts: string[] = [];
  if (summary.orders > 0) {
    parts.push(`${summary.orders} order${summary.orders === 1 ? '' : 's'}`);
  }
  if (summary.deposits > 0) {
    parts.push(`${summary.deposits} deposit${summary.deposits === 1 ? '' : 's'}`);
  }
  if (summary.recentFeed > 0) {
    parts.push(`${summary.recentFeed} feed item${summary.recentFeed === 1 ? '' : 's'}`);
  }
  if (summary.tickets > 0) {
    parts.push(`${summary.tickets} ticket${summary.tickets === 1 ? '' : 's'}`);
  }
  if (summary.refundRequests > 0) {
    parts.push(`${summary.refundRequests} refund request${summary.refundRequests === 1 ? '' : 's'}`);
  }
  if (summary.couponUsages > 0) {
    parts.push(`${summary.couponUsages} coupon usage${summary.couponUsages === 1 ? '' : 's'}`);
  }
  if ((summary.paymentTransactions ?? 0) > 0) {
    parts.push(`${summary.paymentTransactions} payment transaction${summary.paymentTransactions === 1 ? '' : 's'}`);
  }
  if ((summary.paymentWebhooks ?? 0) > 0) {
    parts.push(`${summary.paymentWebhooks} webhook log${summary.paymentWebhooks === 1 ? '' : 's'}`);
  }
  if ((summary.counters ?? 0) > 0) {
    parts.push(`${summary.counters} counter${summary.counters === 1 ? '' : 's'}`);
  }
  if ((summary.carts ?? 0) > 0) {
    parts.push(`${summary.carts} cart${summary.carts === 1 ? '' : 's'}`);
  }

  return `Deleted ${parts.join(', ')} (${summary.totalDeleted} total documents).`;
}

export function isResetWebsiteConfirmationValid(input: string): boolean {
  return input.trim().toUpperCase() === 'RESET WEBSITE';
}

export function formatResetSummary(summary: FullWebsiteResetSummary): string {
  const parts: string[] = [];
  if (summary.ordersDeleted > 0) parts.push(`${summary.ordersDeleted} orders`);
  if (summary.depositsDeleted > 0) parts.push(`${summary.depositsDeleted} deposits`);
  if (summary.recentFeedDeleted > 0) parts.push(`${summary.recentFeedDeleted} feed items`);
  if (summary.ticketsDeleted > 0) parts.push(`${summary.ticketsDeleted} tickets`);
  if (summary.refundRequestsDeleted > 0) parts.push(`${summary.refundRequestsDeleted} refunds`);
  if (summary.couponUsagesDeleted > 0) parts.push(`${summary.couponUsagesDeleted} coupon uses`);
  if ((summary.paymentTransactionsDeleted ?? 0) > 0) parts.push(`${summary.paymentTransactionsDeleted} payment txns`);
  if ((summary.paymentWebhooksDeleted ?? 0) > 0) parts.push(`${summary.paymentWebhooksDeleted} webhooks`);
  if ((summary.countersDeleted ?? 0) > 0) parts.push(`${summary.countersDeleted} counters`);
  if ((summary.cartsDeleted ?? 0) > 0) parts.push(`${summary.cartsDeleted} carts`);
  if (summary.couponsDeleted > 0) parts.push(`${summary.couponsDeleted} coupons`);
  if (summary.usersDeleted > 0) parts.push(`${summary.usersDeleted} users`);
  if (summary.catalogProductsDeleted > 0) parts.push(`${summary.catalogProductsDeleted} games`);
  if ((summary.siteSettingsDeleted ?? 0) > 0) parts.push(`${summary.siteSettingsDeleted} site settings`);
  if ((summary.adminAuditLogsDeleted ?? 0) > 0) parts.push(`${summary.adminAuditLogsDeleted} audit logs`);
  if ((summary.adminsDeleted ?? 0) > 0) parts.push(`${summary.adminsDeleted} admins`);

  const entityText = parts.length > 0 ? parts.join(', ') : '0 documents';
  return `Full website reset complete. Wiped ${entityText} (${summary.totalFirestoreDeleted} Firestore docs, ${summary.rtdbNodesCleared} RTDB nodes cleared). Reseeded: ${summary.reseeded ? 'Yes' : 'No'}.`;
}

