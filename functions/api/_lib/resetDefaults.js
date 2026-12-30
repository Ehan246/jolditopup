// Server-side reset defaults matching src/data/catalog.ts, src/utils/adminLogic.ts,
// and src/utils/paymentGatewayUtils.ts so Cloudflare Pages Functions and Node tests
// can reseed every RTDB path cleanly without hardcoded MFS/payment phone numbers.

export const DEFAULT_SITE_TITLE = 'JoldiTopUp — Game Top-Up & Digital Store BD';
export const DEFAULT_THEME_COLOR = '#6d28d9';

export const DEFAULT_CATEGORIES_SEED = [
  { id: 'special', name: 'Special Offers', slug: 'special', sectionTitle: 'Special Offers', order: 0, isActive: true },
  { id: 'freefire', name: 'Free Fire', slug: 'freefire', sectionTitle: 'Free Fire Top-Up', order: 1, isActive: true },
  { id: 'games', name: 'All Games', slug: 'games', sectionTitle: 'All Games Top-Up', order: 2, isActive: true },
  { id: 'apps', name: 'App Subscriptions', slug: 'apps', sectionTitle: 'App Subscriptions', order: 3, isActive: true },
  { id: 'social', name: 'Social Services', slug: 'social', sectionTitle: 'Social Media Services', order: 4, isActive: true },
  { id: 'mobile', name: 'Mobile Recharge', slug: 'mobile', sectionTitle: 'Mobile Recharge & Packs', order: 5, isActive: true },
];

export const DEFAULT_HERO_SLIDES_SEED = [
  {
    id: 'slide-ff',
    eyebrow: 'Free Fire BD Server',
    title: 'Free Fire Diamond Top-Up (BD)',
    subtitle: 'অর্ডার করতে সঠিক Player UID দিন · ডেলিভারি ১–১০ মিনিট (bKash, Nagad, Rocket ও Wallet)।',
    ctaLabel: 'Order Diamonds',
    targetProductId: 'ff-diamond-bd',
    imageUrl: '',
  },
  {
    id: 'slide-pubg',
    eyebrow: 'PUBG Mobile Global',
    title: 'PUBG Mobile UC & Prime Passes',
    subtitle: 'Global Character ID টপ-আপ (KR/JP/TW/VN প্রযোজ্য নয়) · ডেলিভারি ১–১০ মিনিট।',
    ctaLabel: 'Order PUBG UC',
    targetProductId: 'pubg-mobile-uc',
    imageUrl: '',
  },
  {
    id: 'slide-apps',
    eyebrow: 'Digital Subscriptions',
    title: 'ChatGPT Plus, Netflix & Canva Pro',
    subtitle: 'অর্ডার কনফার্মের ১০–২০ মিনিটের মধ্যে আপনার ইমেইল বা WhatsApp-এ অ্যাক্সেস পাঠানো হয়।',
    ctaLabel: 'Browse Subscriptions',
    targetProductId: 'chatgpt-plus',
    imageUrl: '',
  },
];

export const DEFAULT_NOTICE_BAR_SEED = {
  isEnabled: true,
  text: '২৪/৭ অর্ডার গ্রহণ করা হয় · UID টপ-আপ সাধারণত ১–১০ মিনিটে এবং ম্যানুয়াল অর্ডার ১০–৩০ মিনিটে ডেলিভারি হয়। পেমেন্ট: bKash, Nagad, Rocket ও Upay।',
};

export const DEFAULT_POPUP_SETTINGS_SEED = {
  isEnabled: false,
  title: 'সার্ভিস তথ্য · JoldiTopUp',
  message: 'UID টপ-আপ সাধারণত ১–১০ মিনিটে এবং লগইন বা ম্যানুয়াল অর্ডার ১০–৩০ মিনিটে ডেলিভারি হয়। সহায়তার জন্য WhatsApp বা Support Ticket ব্যবহার করুন।',
  imageUrl: '',
  ctaLabel: 'Browse Catalog',
  ctaLink: 'ff-diamond-bd',
};

export const DEFAULT_FOOTER_SETTINGS_SEED = {
  siteDescription: 'বাংলাদেশি গেম টপ-আপ, ভাউচার ও ডিজিটাল সাবস্ক্রিপশন স্টোর। bKash, Nagad, Rocket ও Upay-তে পেমেন্ট করে ১–৩০ মিনিটে ডেলিভারি পান।',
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

export const DEFAULT_SUPPORT_SETTINGS_SEED = {
  whatsapp: '8801700000000',
  whatsappNumber: '8801700000000',
  whatsappHours: '9:00 AM – 12:00 AM',
  telegramUrl: 'https://t.me/jolditopup',
  supportEmail: 'service@jolditopup.com',
  ticketCategories: ['Order Issue', 'Wallet Deposit', 'Account Help', 'Other'],
  ticketsEnabled: true,
};

export const DEFAULT_POLICY_PAGES_SEED = {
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

export const DEFAULT_GAME_DESCRIPTION_SEED = {
  warningNote: 'অর্ডার করার আগে নিচের নিয়মাবলি ভালোভাবে পড়ুন!',
  content: `<p><b>অর্ডার নিয়মাবলি (Order Rules):</b></p>
<ul>
<li>অর্ডার করার আগে আপনার সঠিক <b>Player UID / Account ID</b> এবং সার্ভার যাচাই করে নিন।</li>
<li>পেমেন্ট ভেরিফাই হলে সাধারণত <b>১–১০ মিনিট</b> (UID টপ-আপ) অথবা <b>১০–৩০ মিনিটের মধ্যে</b> (লগইন অর্ডার) ডেলিভারি সম্পন্ন হয়।</li>
<li>পেমেন্টের জন্য <b>bKash, Nagad, Rocket, Upay</b> অথবা <b>Joldi Wallet</b> ব্যবহার করুন এবং সঠিক Sender Number ও TrxID দিন।</li>
<li>ভুল আইডি বা ভুল সার্ভার দিলে ডেলিভারিকৃত অর্ডার রিফান্ড বা পরিবর্তনযোগ্য নয়।</li>
<li>অর্ডার বিলম্ব হলে Order Number সহ <b>Need Help? WhatsApp</b> বা <b>Support Ticket</b>-এ যোগাযোগ করুন।</li>
</ul>`,
};

export const DEFAULT_GLASS_EFFECT_SEED = {
  enabled: false,
  intensity: 'medium',
};

export const DEFAULT_SEO_SETTINGS_SEED = {
  metaTitle: '',
  metaDescription: '',
};

export const DEFAULT_AUTOMATED_GATEWAYS_SEED = {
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

export const DEFAULT_GENERAL_SETTINGS_SEED = {
  heroTitle: 'Game Top-Up & Digital Vouchers BD',
  heroSubtitle: 'অর্ডার করতে সঠিক Player UID দিন · ডেলিভারি ১–১০ মিনিট (bKash, Nagad, Rocket ও Wallet)।',
  heroCtaLabel: 'Order Top-Up',
  checkoutInstructions: 'নিচের {method} নম্বরে সঠিক টাকা পাঠিয়ে আপনার Sender Number এবং TrxID দিন।',
  orderSuccessMessage: 'অর্ডার গৃহীত হয়েছে। পেমেন্ট ভেরিফাই হওয়ার পর ডেলিভারি প্রক্রিয়া শুরু হবে।',
  orderErrorMessage: 'অর্ডার সম্পন্ন করা যায়নি। অনুগ্রহ করে Player ID ও পেমেন্ট তথ্য যাচাই করুন।',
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

export const DEFAULT_MAINTENANCE_SETTINGS_SEED = {
  enabled: false,
  message: 'সাইটের রক্ষণাবেক্ষণ কাজ চলছে · অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।',
  estimatedReturn: '',
};

export const DEFAULT_CATALOG_SEED = [
  {
    id: 'ff-mystery-box',
    slug: 'ff-mystery-box',
    title: 'FF Mystery Box',
    subtitle: 'BD server diamond bundle box via UID',
    category: 'special',
    categoryLabel: 'Special Offer',
    deliverySpeed: '1–5 Mins',
    inputKind: 'uid',
    inputLabel: 'Free Fire Player UID',
    inputPlaceholder: 'e.g. 2481950312',
    accentFrom: '#4f46e5',
    accentTo: '#7c3aed',
    iconKey: 'sparkles',
    instructions: [
      'Valid only for Free Fire Bangladesh (BD) server UIDs.',
      'Delivery completes within 1–5 minutes after payment verification.',
    ],
    packages: [
      { id: 'mb-silver', label: 'Silver Mystery Box (50–115 DM)', priceBdt: 49, popular: true },
      { id: 'mb-gold', label: 'Gold Mystery Box (115–480 DM)', priceBdt: 115 },
      { id: 'mb-royal', label: 'Royal Mystery Box (355–1240 DM)', priceBdt: 285 },
    ],
  },
  {
    id: 'ff-id-like-max',
    slug: 'ff-id-like-max',
    title: 'FF ID Like Max',
    subtitle: 'Daily Free Fire profile likes',
    category: 'special',
    categoryLabel: 'Special Offer',
    deliverySpeed: '5–15 Mins',
    inputKind: 'uid',
    inputLabel: 'Free Fire Player UID',
    inputPlaceholder: 'e.g. 2481950312',
    accentFrom: '#2563eb',
    accentTo: '#4338ca',
    iconKey: 'sparkles',
    instructions: [
      'Usable once every 24 hours per Free Fire UID.',
      'Keep your in-game profile public until delivery completes.',
    ],
    packages: [
      { id: 'like-100', label: '100 FF Profile Likes', priceBdt: 8, popular: true },
      { id: 'like-200', label: '200 FF Profile Likes', priceBdt: 14 },
      { id: 'like-500', label: '500 FF Profile Likes', priceBdt: 32 },
    ],
  },
  {
    id: 'ff-friday-offer',
    slug: 'ff-friday-offer',
    title: 'FF Friday Super Offer',
    subtitle: 'Weekly BD diamond bundles',
    category: 'special',
    categoryLabel: 'Special Offer',
    deliverySpeed: '1–5 Mins',
    inputKind: 'uid',
    inputLabel: 'Free Fire Player UID',
    inputPlaceholder: 'e.g. 2481950312',
    accentFrom: '#6d28d9',
    accentTo: '#9333ea',
    iconKey: 'crown',
    instructions: [
      'Valid for Bangladesh (BD) server Free Fire accounts.',
      'Check your Player UID carefully before submitting payment.',
    ],
    packages: [
      { id: 'fri-138', label: '138 Diamonds Offer', priceBdt: 89, popular: true },
      { id: 'fri-505', label: '505 Diamonds Offer', priceBdt: 325 },
      { id: 'fri-1150', label: '1150 Diamonds Offer', priceBdt: 730 },
    ],
  },
  {
    id: 'ff-diamond-bd',
    slug: 'free-fire-topup-bd',
    title: 'Free Fire Diamond (BD)',
    subtitle: 'Bangladesh server UID top-up',
    category: 'freefire',
    categoryLabel: 'Free Fire',
    deliverySpeed: '1–5 Mins',
    inputKind: 'uid',
    inputLabel: 'Free Fire Player UID',
    inputPlaceholder: 'Enter 8–12 digit Player ID',
    accentFrom: '#4338ca',
    accentTo: '#6d28d9',
    iconKey: 'diamond',
    instructions: [
      'Valid only for Free Fire Bangladesh (BD) server accounts.',
      'Verify your Player UID from your in-game profile before paying.',
      'Delivers within 1–5 minutes after payment verification.',
    ],
    packages: [
      { id: 'ff-25', label: '25 Diamond', priceBdt: 24 },
      { id: 'ff-50', label: '50 Diamond', priceBdt: 42 },
      { id: 'ff-115', label: '115 Diamond', priceBdt: 78, popular: true },
      { id: 'ff-240', label: '240 Diamond', priceBdt: 158 },
      { id: 'ff-355', label: '355 Diamond', priceBdt: 235 },
      { id: 'ff-480', label: '480 Diamond', priceBdt: 315 },
      { id: 'ff-610', label: '610 Diamond', priceBdt: 395, popular: true },
      { id: 'ff-1240', label: '1240 Diamond', priceBdt: 785 },
      { id: 'ff-2530', label: '2530 Diamond', priceBdt: 1560 },
      { id: 'ff-5060', label: '5060 Diamond', priceBdt: 3120 },
    ],
  },
  {
    id: 'ff-weekly-membership',
    slug: 'weekly-membership',
    title: 'Weekly Membership',
    subtitle: '450 Diamonds total over 7 days',
    category: 'freefire',
    categoryLabel: 'Free Fire',
    deliverySpeed: '1–5 Mins',
    inputKind: 'uid',
    inputLabel: 'Free Fire Player UID',
    inputPlaceholder: 'Enter Player UID',
    accentFrom: '#5b21b6',
    accentTo: '#4f46e5',
    iconKey: 'crown',
    instructions: [
      'Valid for Bangladesh (BD) server accounts via Player UID.',
      'Gives immediate diamonds plus daily claimable rewards for 7 days.',
    ],
    packages: [
      { id: 'wm-1x', label: '1X Weekly Membership', priceBdt: 155, popular: true },
      { id: 'wm-2x', label: '2X Weekly Membership', priceBdt: 308 },
      { id: 'wm-3x', label: '3X Weekly Membership', priceBdt: 460 },
    ],
  },
  {
    id: 'ff-monthly-membership',
    slug: 'monthly-membership',
    title: 'Monthly Membership',
    subtitle: '2600 Diamonds value over 30 days',
    category: 'freefire',
    categoryLabel: 'Free Fire',
    deliverySpeed: '1–5 Mins',
    inputKind: 'uid',
    inputLabel: 'Free Fire Player UID',
    inputPlaceholder: 'Enter Player UID',
    accentFrom: '#7c3aed',
    accentTo: '#4338ca',
    iconKey: 'crown',
    instructions: [
      'Valid for BD server accounts via Player UID.',
      'Grants immediate diamonds plus 30-day daily claim rewards.',
    ],
    packages: [
      { id: 'mm-1x', label: '1X Monthly Membership', priceBdt: 760, popular: true },
      { id: 'mm-combo', label: '1X Weekly + 1X Monthly', priceBdt: 910 },
    ],
  },
  {
    id: 'ff-weekly-lite',
    slug: 'weekly-lite-membership',
    title: 'Weekly Lite Membership',
    subtitle: '7-day lite diamond pass',
    category: 'freefire',
    categoryLabel: 'Free Fire',
    deliverySpeed: '1–5 Mins',
    inputKind: 'uid',
    inputLabel: 'Free Fire Player UID',
    inputPlaceholder: 'Enter Player UID',
    accentFrom: '#4f46e5',
    accentTo: '#0284c7',
    iconKey: 'diamond',
    instructions: ['Ensure your account has not reached the Weekly Lite stack limit.'],
    packages: [
      { id: 'wl-1x', label: '1X Weekly Lite', priceBdt: 43, popular: true },
      { id: 'wl-2x', label: '2X Weekly Lite', priceBdt: 85 },
    ],
  },
  {
    id: 'ff-level-up-pass',
    slug: 'new-level-up-pass',
    title: 'New Level Up Pass',
    subtitle: 'Milestone diamond pass up to Lv. 30',
    category: 'freefire',
    categoryLabel: 'Free Fire',
    deliverySpeed: '5–10 Mins',
    inputKind: 'uid',
    inputLabel: 'Free Fire Player UID',
    inputPlaceholder: 'Enter Player UID',
    accentFrom: '#6d28d9',
    accentTo: '#db2777',
    iconKey: 'sparkles',
    instructions: ['Available once per Free Fire account if Level Up Pass is unclaimed.'],
    packages: [
      { id: 'lup-full', label: 'Full Level Up Pass (1270 DM)', priceBdt: 185, popular: true },
      { id: 'lup-lv6', label: 'Lv. 6 Starter Pass', priceBdt: 48 },
    ],
  },
  {
    id: 'unipin-voucher-bd',
    slug: 'unipin-voucher-bd',
    title: 'UniPin Voucher (BD)',
    subtitle: 'Redeemable PIN code in Order Receipt',
    category: 'freefire',
    categoryLabel: 'Voucher PIN',
    deliverySpeed: '1–5 Mins',
    inputKind: 'phone',
    inputLabel: 'Delivery Mobile / WhatsApp Number',
    inputPlaceholder: '01XXXXXXXXX',
    accentFrom: '#1d4ed8',
    accentTo: '#4f46e5',
    iconKey: 'voucher',
    instructions: [
      'Your BDMB UniPin PIN appears in your Order Receipt after verification.',
      'Valid for Bangladesh region Free Fire Shop redemption.',
    ],
    packages: [
      { id: 'up-20', label: '20 UC / 25 DM Voucher', priceBdt: 23 },
      { id: 'up-100', label: '100 UC / 115 DM Voucher', priceBdt: 77, popular: true },
      { id: 'up-500', label: '500 UC / 610 DM Voucher', priceBdt: 388 },
      { id: 'up-1000', label: '1000 UC / 1240 DM Voucher', priceBdt: 775 },
    ],
  },
  {
    id: 'pubg-mobile-uc',
    slug: 'pubg-mobile-uc',
    title: 'PUBG Mobile UC',
    subtitle: 'Global server Character ID recharge',
    category: 'games',
    categoryLabel: 'PUBG Mobile',
    deliverySpeed: '1–5 Mins',
    inputKind: 'uid',
    inputLabel: 'PUBG Character ID',
    inputPlaceholder: 'e.g. 5182940123',
    accentFrom: '#b45309',
    accentTo: '#d97706',
    iconKey: 'uc',
    instructions: [
      'Copy your numeric Character ID from your PUBG Mobile profile.',
      'Global accounts only (excludes KR, JP, TW, and VN servers).',
    ],
    packages: [
      { id: 'uc-60', label: '60 UC', priceBdt: 118 },
      { id: 'uc-325', label: '325 UC', priceBdt: 585, popular: true },
      { id: 'uc-660', label: '660 UC', priceBdt: 1165, popular: true },
      { id: 'uc-1800', label: '1800 UC', priceBdt: 2890 },
      { id: 'uc-3850', label: '3850 UC', priceBdt: 5720 },
      { id: 'uc-8100', label: '8100 UC', priceBdt: 11350 },
    ],
  },
  {
    id: 'mobile-legends',
    slug: 'mobile-legends',
    title: 'Mobile Legends',
    subtitle: 'Global MLBB Diamonds & Weekly Pass',
    category: 'games',
    categoryLabel: 'MLBB',
    deliverySpeed: '1–5 Mins',
    inputKind: 'uid_zone',
    inputLabel: 'MLBB User ID',
    inputPlaceholder: 'e.g. 48291042',
    secondaryInputLabel: 'Zone ID',
    secondaryInputPlaceholder: 'e.g. 2094',
    accentFrom: '#1e40af',
    accentTo: '#0284c7',
    iconKey: 'shield',
    instructions: [
      'Enter both your numeric User ID and 4–5 digit Zone ID.',
      'Not valid for Indonesia or Malaysia locked promo events.',
    ],
    packages: [
      { id: 'ml-86', label: '86 Diamonds', priceBdt: 165 },
      { id: 'ml-172', label: '172 Diamonds', priceBdt: 325, popular: true },
      { id: 'ml-257', label: '257 Diamonds', priceBdt: 485 },
      { id: 'ml-706', label: '706 Diamonds', priceBdt: 1290 },
      { id: 'ml-wdp', label: 'Weekly Diamond Pass', priceBdt: 215, popular: true },
    ],
  },
  {
    id: 'efootball-coin',
    slug: 'e-football-coin',
    title: 'eFootball Coins',
    subtitle: 'Official Konami eFootball mobile coins',
    category: 'games',
    categoryLabel: 'eFootball',
    deliverySpeed: '5–10 Mins',
    inputKind: 'email',
    inputLabel: 'Konami ID Email',
    inputPlaceholder: 'player@example.com',
    accentFrom: '#1d4ed8',
    accentTo: '#312e81',
    iconKey: 'gamepad',
    instructions: ['Provide your linked Konami ID email; our agent verifies safely.'],
    packages: [
      { id: 'ef-130', label: '130 eFootball Coins', priceBdt: 145 },
      { id: 'ef-550', label: '550 eFootball Coins', priceBdt: 560, popular: true },
      { id: 'ef-1040', label: '1040 eFootball Coins', priceBdt: 1080 },
      { id: 'ef-2130', label: '2130 eFootball Coins', priceBdt: 2120 },
    ],
  },
  {
    id: 'cod-mobile',
    slug: 'call-of-duty-mobile',
    title: 'Call of Duty Mobile',
    subtitle: 'CODM CP via Player ID',
    category: 'games',
    categoryLabel: 'COD Mobile',
    deliverySpeed: '3–8 Mins',
    inputKind: 'uid',
    inputLabel: 'CODM Player OpenID / UID',
    inputPlaceholder: 'Enter CODM UID',
    accentFrom: '#334155',
    accentTo: '#0f172a',
    iconKey: 'gamepad',
    instructions: ['Find your OpenID inside Settings -> Legal and Privacy.'],
    packages: [
      { id: 'cod-80', label: '80 CP', priceBdt: 125 },
      { id: 'cod-420', label: '420 CP', priceBdt: 590, popular: true },
      { id: 'cod-880', label: '880 CP', priceBdt: 1170 },
    ],
  },
  {
    id: 'clash-of-clans',
    slug: 'clash-of-clans',
    title: 'Clash of Clans',
    subtitle: 'Gold Pass & Gems via Player Tag',
    category: 'games',
    categoryLabel: 'Supercell',
    deliverySpeed: '5–10 Mins',
    inputKind: 'uid',
    inputLabel: 'Player Tag (without #)',
    inputPlaceholder: 'e.g. 9PQ2V8LR',
    accentFrom: '#047857',
    accentTo: '#065f46',
    iconKey: 'shield',
    instructions: ['Enter your Supercell Player Tag carefully.'],
    packages: [
      { id: 'coc-gp', label: 'Gold Pass', priceBdt: 795, popular: true },
      { id: 'coc-500', label: '500 Gems', priceBdt: 590 },
      { id: 'coc-1200', label: '1200 Gems', priceBdt: 1180 },
    ],
  },
  {
    id: 'roblox-topup',
    slug: 'roblox-topup',
    title: 'Roblox Robux',
    subtitle: 'Instant Robux PIN & account gift',
    category: 'games',
    categoryLabel: 'Roblox',
    deliverySpeed: '2–5 Mins',
    inputKind: 'email',
    inputLabel: 'Roblox Username or Email',
    inputPlaceholder: 'username or email',
    accentFrom: '#3f3f46',
    accentTo: '#18181b',
    iconKey: 'gamepad',
    instructions: ['Provide your Roblox username for instant digital code delivery.'],
    packages: [
      { id: 'rbx-400', label: '400 Robux', priceBdt: 580 },
      { id: 'rbx-800', label: '800 Robux', priceBdt: 1150, popular: true },
      { id: 'rbx-1700', label: '1700 Robux', priceBdt: 2290 },
    ],
  },
  {
    id: 'genshin-impact',
    slug: 'genshin-impact',
    title: 'Genshin Impact',
    subtitle: 'Genesis Crystals & Welkin Moon',
    category: 'games',
    categoryLabel: 'HoYoverse',
    deliverySpeed: '15 Sec Auto',
    inputKind: 'uid_zone',
    inputLabel: 'Genshin UID',
    inputPlaceholder: 'e.g. 812940213',
    secondaryInputLabel: 'Server Region',
    secondaryInputPlaceholder: 'Asia / America / EU',
    accentFrom: '#4338ca',
    accentTo: '#2563eb',
    iconKey: 'diamond',
    instructions: ['Select the correct server (Asia is default in Bangladesh).'],
    packages: [
      { id: 'gi-welkin', label: 'Blessing of the Welkin Moon', priceBdt: 520, popular: true },
      { id: 'gi-330', label: '300+30 Genesis Crystals', priceBdt: 530 },
      { id: 'gi-1090', label: '980+110 Genesis Crystals', priceBdt: 1620 },
    ],
  },
  {
    id: 'fc-mobile',
    slug: 'fc-mobile',
    title: 'FC Mobile Points',
    subtitle: 'EA Sports FC Mobile Silver & Points',
    category: 'games',
    categoryLabel: 'EA Sports',
    deliverySpeed: '3–10 Mins',
    inputKind: 'uid',
    inputLabel: 'FC Mobile UID',
    inputPlaceholder: 'Enter numeric UID',
    accentFrom: '#0f766e',
    accentTo: '#047857',
    iconKey: 'gamepad',
    instructions: ['Copy your UID from Settings inside FC Mobile.'],
    packages: [
      { id: 'fc-100', label: '100 FC Points', priceBdt: 125 },
      { id: 'fc-500', label: '500 FC Points', priceBdt: 575, popular: true },
      { id: 'fc-1050', label: '1050 FC Points', priceBdt: 1140 },
    ],
  },
  {
    id: 'chatgpt-plus',
    slug: 'chatgpt-premium',
    title: 'ChatGPT Plus',
    subtitle: 'Monthly Plus subscription plans',
    category: 'apps',
    categoryLabel: 'App Subscription',
    deliverySpeed: '10–20 Mins',
    inputKind: 'email',
    inputLabel: 'Delivery Email Address',
    inputPlaceholder: 'you@gmail.com',
    accentFrom: '#0f172a',
    accentTo: '#334155',
    iconKey: 'app',
    instructions: [
      'Personal plan activates on your email or delivers account credentials.',
      '30-day warranty supported via WhatsApp and Support Tickets.',
    ],
    packages: [
      { id: 'gpt-shared', label: '1 Month Shared Workspace', priceBdt: 490 },
      { id: 'gpt-private', label: '1 Month Personal Plus', priceBdt: 2150, popular: true },
    ],
  },
  {
    id: 'netflix-premium',
    slug: 'netflix-premium',
    title: 'Netflix 4K UHD',
    subtitle: 'PIN-locked private screen profiles',
    category: 'apps',
    categoryLabel: 'App Subscription',
    deliverySpeed: '5–15 Mins',
    inputKind: 'email',
    inputLabel: 'WhatsApp / Email for Credentials',
    inputPlaceholder: 'you@gmail.com',
    accentFrom: '#b91c1c',
    accentTo: '#7f1d1d',
    iconKey: 'app',
    instructions: ['Supports 1 screen at a time on TV, mobile, or laptop.'],
    packages: [
      { id: 'nf-1m', label: '1 Month 1 Screen (4K + PIN)', priceBdt: 340, popular: true },
      { id: 'nf-3m', label: '3 Months 1 Screen (4K + PIN)', priceBdt: 980 },
    ],
  },
  {
    id: 'canva-pro',
    slug: 'canva-pro',
    title: 'Canva Pro',
    subtitle: 'Team invite sent to your Canva email',
    category: 'apps',
    categoryLabel: 'App Subscription',
    deliverySpeed: '5–15 Mins',
    inputKind: 'email',
    inputLabel: 'Your Canva Email',
    inputPlaceholder: 'designer@gmail.com',
    accentFrom: '#0284c7',
    accentTo: '#6d28d9',
    iconKey: 'app',
    instructions: ['Open the team invite link sent to your email to enable Pro access.'],
    packages: [
      { id: 'canva-1y', label: '1 Year Personal Invite', priceBdt: 199, popular: true },
      { id: 'canva-3y', label: '3 Years Edu Pro Invite', priceBdt: 390 },
    ],
  },
  {
    id: 'youtube-premium',
    slug: 'youtube-premium',
    title: 'YouTube Premium',
    subtitle: 'Ad-free YouTube & YouTube Music',
    category: 'apps',
    categoryLabel: 'App Subscription',
    deliverySpeed: '10–20 Mins',
    inputKind: 'email',
    inputLabel: 'Google / YouTube Email',
    inputPlaceholder: 'you@gmail.com',
    accentFrom: '#dc2626',
    accentTo: '#991b1b',
    iconKey: 'app',
    instructions: ['Activates on your personal Gmail via Google Family invite.'],
    packages: [
      { id: 'yt-1m', label: '1 Month Family Invite', priceBdt: 165, popular: true },
      { id: 'yt-6m', label: '6 Months Individual Plan', priceBdt: 890 },
    ],
  },
  {
    id: 'hoichoi-chorki',
    slug: 'hoichoi-chorki-bundle',
    title: 'Hoichoi & Chorki',
    subtitle: 'Bangla OTT streaming passes',
    category: 'apps',
    categoryLabel: 'App Subscription',
    deliverySpeed: '10–15 Mins',
    inputKind: 'phone',
    inputLabel: 'Registered Mobile Number',
    inputPlaceholder: '01XXXXXXXXX',
    accentFrom: '#e11d48',
    accentTo: '#be123c',
    iconKey: 'app',
    instructions: ['Valid for Bangladesh mobile numbers on Mobile & Smart TV.'],
    packages: [
      { id: 'chorki-1m', label: 'Chorki 1 Month', priceBdt: 99, popular: true },
      { id: 'hoichoi-3m', label: 'Hoichoi 3 Months', priceBdt: 299 },
      { id: 'ott-combo', label: 'Chorki + Hoichoi 1 Month Combo', priceBdt: 175 },
    ],
  },
  {
    id: 'chamet-bigo-diamond',
    slug: 'chamet-diamond',
    title: 'Chamet & Bigo Diamonds',
    subtitle: 'Live-streaming app diamond top-up',
    category: 'social',
    categoryLabel: 'Social Live',
    deliverySpeed: '1–5 Mins',
    inputKind: 'uid',
    inputLabel: 'Chamet / Bigo User ID',
    inputPlaceholder: 'Enter numeric ID',
    accentFrom: '#db2777',
    accentTo: '#9333ea',
    iconKey: 'social',
    instructions: ['Enter your numeric Chamet or Bigo User ID carefully.'],
    packages: [
      { id: 'ch-6250', label: '6,250 Chamet Diamonds', priceBdt: 145, popular: true },
      { id: 'ch-18750', label: '18,750 Chamet Diamonds', priceBdt: 420 },
      { id: 'bg-210', label: '210 Bigo Diamonds', priceBdt: 475 },
    ],
  },
  {
    id: 'tiktok-coins',
    slug: 'tiktok-coin',
    title: 'TikTok Coins',
    subtitle: 'TikTok account coin recharge',
    category: 'social',
    categoryLabel: 'Social Media',
    deliverySpeed: '5–15 Mins',
    inputKind: 'email',
    inputLabel: 'TikTok Username (@handle)',
    inputPlaceholder: '@username',
    accentFrom: '#0f172a',
    accentTo: '#be123c',
    iconKey: 'social',
    instructions: ['Keep your TikTok account public while the recharge is processing.'],
    packages: [
      { id: 'tt-350', label: '350 TikTok Coins', priceBdt: 520, popular: true },
      { id: 'tt-700', label: '700 TikTok Coins', priceBdt: 1020 },
      { id: 'tt-1400', label: '1400 TikTok Coins', priceBdt: 2010 },
    ],
  },
  {
    id: 'fb-page-growth',
    slug: 'facebook-page-followers',
    title: 'FB Page Followers',
    subtitle: 'Facebook page follower packages',
    category: 'social',
    categoryLabel: 'Social Media',
    deliverySpeed: '15–60 Mins',
    inputKind: 'email',
    inputLabel: 'Facebook Page URL / Username',
    inputPlaceholder: 'https://facebook.com/yourpage',
    accentFrom: '#1d4ed8',
    accentTo: '#2563eb',
    iconKey: 'social',
    instructions: ['Keep your Facebook page public and visible in Bangladesh.'],
    packages: [
      { id: 'fb-1k', label: '1,000 Page Followers', priceBdt: 180, popular: true },
      { id: 'fb-5k', label: '5,000 Page Followers', priceBdt: 820 },
    ],
  },
  {
    id: 'gp-internet-minute',
    slug: 'grameen-internet-minute-offer',
    title: 'Grameenphone Packs',
    subtitle: 'GP Internet & Minute bundles',
    category: 'mobile',
    categoryLabel: 'Mobile Telecom',
    deliverySpeed: '2–10 Mins',
    inputKind: 'phone',
    inputLabel: 'Grameenphone Number',
    inputPlaceholder: '017XXXXXXXX',
    accentFrom: '#0284c7',
    accentTo: '#0369a1',
    iconKey: 'mobile',
    instructions: ['Valid for prepaid Grameenphone numbers (017 / 013).'],
    packages: [
      { id: 'gp-15gb', label: '15 GB + 100 Min (30 Days)', priceBdt: 365, popular: true },
      { id: 'gp-40gb', label: '40 GB + 400 Min (30 Days)', priceBdt: 585 },
      { id: 'gp-200m', label: '300 Minutes (30 Days)', priceBdt: 195 },
    ],
  },
  {
    id: 'robi-airtel-packs',
    slug: 'robi-airtel-internet-minute',
    title: 'Robi & Airtel Offers',
    subtitle: 'Monthly Internet & Talktime bundles',
    category: 'mobile',
    categoryLabel: 'Mobile Telecom',
    deliverySpeed: '2–10 Mins',
    inputKind: 'phone',
    inputLabel: 'Robi / Airtel Number',
    inputPlaceholder: '018XXXXXXXX or 016XXXXXXXX',
    accentFrom: '#dc2626',
    accentTo: '#e11d48',
    iconKey: 'mobile',
    instructions: ['Applicable to prepaid Robi (018) and Airtel (016) numbers.'],
    packages: [
      { id: 'ra-25gb', label: '25 GB + 200 Min (30 Days)', priceBdt: 398, popular: true },
      { id: 'ra-50gb', label: '50 GB + 500 Min (30 Days)', priceBdt: 595 },
    ],
  },
  {
    id: 'banglalink-packs',
    slug: 'banglalink-internet-minute',
    title: 'Banglalink Bundles',
    subtitle: 'BL Drive Data & Combo packs',
    category: 'mobile',
    categoryLabel: 'Mobile Telecom',
    deliverySpeed: '2–10 Mins',
    inputKind: 'phone',
    inputLabel: 'Banglalink Number',
    inputPlaceholder: '019XXXXXXXX or 014XXXXXXXX',
    accentFrom: '#ea580c',
    accentTo: '#d97706',
    iconKey: 'mobile',
    instructions: ['Valid for Banglalink (019 / 014) prepaid SIMs.'],
    packages: [
      { id: 'bl-20gb', label: '20 GB + 150 Min (30 Days)', priceBdt: 325, popular: true },
      { id: 'bl-45gb', label: '45 GB + 350 Min (30 Days)', priceBdt: 499 },
    ],
  },
  {
    id: 'brilliant-aalap-recharge',
    slug: 'brilliant-aalap-recharge',
    title: 'Brilliant & Aalap',
    subtitle: 'IP calling app balance recharge',
    category: 'mobile',
    categoryLabel: 'IP Telecom',
    deliverySpeed: '1–5 Mins',
    inputKind: 'phone',
    inputLabel: 'Brilliant / Aalap Number',
    inputPlaceholder: '096XXXXXXXX or 01XXXXXXXXX',
    accentFrom: '#0f766e',
    accentTo: '#0d9488',
    iconKey: 'mobile',
    instructions: ['Supports Brilliant Connect and BTCL Aalap numbers.'],
    packages: [
      { id: 'ip-50', label: '৳50 App Balance', priceBdt: 49 },
      { id: 'ip-100', label: '৳100 App Balance', priceBdt: 97, popular: true },
      { id: 'ip-500', label: '৳500 App Balance', priceBdt: 482 },
    ],
  },
];

export function buildRtdbReseedPayload(nowMs = Date.now()) {
  const games = {};
  DEFAULT_CATALOG_SEED.forEach((product, index) => {
    games[product.id] = {
      id: product.id,
      slug: product.slug,
      title: product.title,
      subtitle: product.subtitle || '',
      description: '',
      category: product.category,
      categoryLabel: product.categoryLabel,
      deliverySpeed: product.deliverySpeed,
      inputKind: product.inputKind,
      inputLabel: product.inputLabel,
      inputPlaceholder: product.inputPlaceholder || '',
      secondaryInputLabel: product.secondaryInputLabel || '',
      secondaryInputPlaceholder: product.secondaryInputPlaceholder || '',
      imageUrl: '',
      accentFrom: product.accentFrom,
      accentTo: product.accentTo,
      iconKey: product.iconKey,
      badge: 'none',
      isActive: true,
      sortOrder: index,
      instructions: product.instructions || [],
      packages: (product.packages || []).map((pkg, pkgIdx) => ({
        id: pkg.id,
        label: pkg.label,
        priceBdt: Number(pkg.priceBdt),
        unitAmount: '',
        bonus: '',
        popular: Boolean(pkg.popular),
        isActive: true,
        inStock: true,
        imageUrl: '',
        order: pkgIdx,
      })),
      updatedAtMs: nowMs,
    };
  });

  const banners = {};
  DEFAULT_HERO_SLIDES_SEED.forEach((slide, idx) => {
    banners[slide.id] = {
      id: slide.id,
      imageUrl: slide.imageUrl || '',
      order: idx,
      createdAtMs: nowMs,
      ...(slide.eyebrow ? { eyebrow: slide.eyebrow } : {}),
      ...(slide.title ? { title: slide.title } : {}),
      ...(slide.subtitle ? { subtitle: slide.subtitle } : {}),
      ...(slide.ctaLabel ? { ctaLabel: slide.ctaLabel } : {}),
      ...(slide.targetProductId ? { targetProductId: slide.targetProductId } : {}),
    };
  });

  const settings = {
    siteTitle: DEFAULT_SITE_TITLE,
    logoUrl: '',
    faviconUrl: '',
    bannersEmpty: false,
    updatedAtMs: nowMs,
    categories: DEFAULT_CATEGORIES_SEED.map((c, idx) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      sectionTitle: c.sectionTitle,
      order: Number.isFinite(c.order) ? c.order : idx,
      isActive: c.isActive !== false,
    })),
    noticeBar: {
      ...DEFAULT_NOTICE_BAR_SEED,
      updatedAtMs: nowMs,
    },
    popup: {
      ...DEFAULT_POPUP_SETTINGS_SEED,
      updatedAtMs: nowMs,
    },
    footer: {
      ...DEFAULT_FOOTER_SETTINGS_SEED,
      updatedAtMs: nowMs,
    },
    support: {
      ...DEFAULT_SUPPORT_SETTINGS_SEED,
      updatedAtMs: nowMs,
    },
    policies: {
      ...DEFAULT_POLICY_PAGES_SEED,
    },
    gameDescription: {
      ...DEFAULT_GAME_DESCRIPTION_SEED,
      updatedAtMs: nowMs,
    },
    themeColor: DEFAULT_THEME_COLOR,
    glassEffect: {
      ...DEFAULT_GLASS_EFFECT_SEED,
    },
    seo: {
      ...DEFAULT_SEO_SETTINGS_SEED,
    },
    // Empty manual payment/deposit channels (never seed fake phone numbers)
    paymentGateways: null,
    depositMethods: null,
    automatedGateways: {
      ...DEFAULT_AUTOMATED_GATEWAYS_SEED,
      updatedAtMs: nowMs,
    },
    general: {
      ...DEFAULT_GENERAL_SETTINGS_SEED,
      updatedAtMs: nowMs,
    },
    maintenance: {
      ...DEFAULT_MAINTENANCE_SETTINGS_SEED,
      updatedAtMs: nowMs,
    },
  };

  return {
    games,
    banners,
    settings,
  };
}
