// Pure, Workers-compatible logic for EmonPay checkout, pricing, coupon validation, and webhook verification.

export const EMONPAY_BASE_URL = 'https://pay.emonpay.xyz';

// Fallback package prices aligned with src/data/catalog.ts in case RTDB/Firestore catalog has not been seeded yet.
export const DEFAULT_CATALOG_PRICES = {
  'ff-mystery-box': {
    title: 'FF Mystery Box',
    categoryLabel: 'Special Offer',
    isActive: true,
    packages: {
      'mb-silver': { label: 'Silver Mystery Box (50–115 DM)', priceBdt: 49 },
      'mb-gold': { label: 'Gold Mystery Box (115–480 DM)', priceBdt: 115 },
      'mb-royal': { label: 'Royal Mystery Box (355–1240 DM)', priceBdt: 285 },
    },
  },
  'ff-id-like-max': {
    title: 'FF ID Like Max',
    categoryLabel: 'Special Offer',
    isActive: true,
    packages: {
      'like-100': { label: '100 FF Profile Likes', priceBdt: 8 },
      'like-200': { label: '200 FF Profile Likes', priceBdt: 14 },
      'like-500': { label: '500 FF Profile Likes', priceBdt: 32 },
    },
  },
  'ff-friday-offer': {
    title: 'FF Friday Super Offer',
    categoryLabel: 'Special Offer',
    isActive: true,
    packages: {
      'fri-138': { label: '138 Diamonds Offer', priceBdt: 89 },
      'fri-505': { label: '505 Diamonds Offer', priceBdt: 325 },
      'fri-1150': { label: '1150 Diamonds Offer', priceBdt: 730 },
    },
  },
  'ff-diamond-bd': {
    title: 'Free Fire Diamond (BD)',
    categoryLabel: 'Free Fire',
    isActive: true,
    packages: {
      'ff-25': { label: '25 Diamond', priceBdt: 24 },
      'ff-50': { label: '50 Diamond', priceBdt: 42 },
      'ff-115': { label: '115 Diamond', priceBdt: 78 },
      'ff-240': { label: '240 Diamond', priceBdt: 158 },
      'ff-355': { label: '355 Diamond', priceBdt: 235 },
      'ff-480': { label: '480 Diamond', priceBdt: 315 },
      'ff-610': { label: '610 Diamond', priceBdt: 395 },
      'ff-1240': { label: '1240 Diamond', priceBdt: 785 },
      'ff-2530': { label: '2530 Diamond', priceBdt: 1560 },
      'ff-5060': { label: '5060 Diamond', priceBdt: 3120 },
    },
  },
  'ff-weekly-membership': {
    title: 'Weekly Membership',
    categoryLabel: 'Free Fire',
    isActive: true,
    packages: {
      'wm-1x': { label: '1X Weekly Membership', priceBdt: 155 },
      'wm-2x': { label: '2X Weekly Membership', priceBdt: 308 },
      'wm-3x': { label: '3X Weekly Membership', priceBdt: 460 },
    },
  },
  'ff-monthly-membership': {
    title: 'Monthly Membership',
    categoryLabel: 'Free Fire',
    isActive: true,
    packages: {
      'mm-1x': { label: '1X Monthly Membership', priceBdt: 760 },
      'mm-combo': { label: '1X Weekly + 1X Monthly', priceBdt: 910 },
    },
  },
  'ff-weekly-lite': {
    title: 'Weekly Lite Membership',
    categoryLabel: 'Free Fire',
    isActive: true,
    packages: {
      'wl-1x': { label: '1X Weekly Lite', priceBdt: 43 },
      'wl-2x': { label: '2X Weekly Lite', priceBdt: 85 },
    },
  },
  'ff-level-up-pass': {
    title: 'New Level Up Pass',
    categoryLabel: 'Free Fire',
    isActive: true,
    packages: {
      'lup-full': { label: 'Full Level Up Pass (1270 DM)', priceBdt: 185 },
      'lup-lv6': { label: 'Lv. 6 Starter Pass', priceBdt: 48 },
    },
  },
  'unipin-voucher-bd': {
    title: 'UniPin Voucher (BD)',
    categoryLabel: 'Voucher PIN',
    isActive: true,
    packages: {
      'up-20': { label: '20 UC / 25 DM Voucher', priceBdt: 23 },
      'up-100': { label: '100 UC / 115 DM Voucher', priceBdt: 77 },
      'up-500': { label: '500 UC / 610 DM Voucher', priceBdt: 388 },
      'up-1000': { label: '1000 UC / 1240 DM Voucher', priceBdt: 775 },
    },
  },
  'pubg-mobile-uc': {
    title: 'PUBG Mobile UC',
    categoryLabel: 'PUBG Mobile',
    isActive: true,
    packages: {
      'uc-60': { label: '60 UC', priceBdt: 118 },
      'uc-325': { label: '325 UC', priceBdt: 585 },
      'uc-660': { label: '660 UC', priceBdt: 1165 },
      'uc-1800': { label: '1800 UC', priceBdt: 2890 },
      'uc-3850': { label: '3850 UC', priceBdt: 5720 },
      'uc-8100': { label: '8100 UC', priceBdt: 11350 },
    },
  },
  'mobile-legends': {
    title: 'Mobile Legends',
    categoryLabel: 'MLBB',
    isActive: true,
    packages: {
      'ml-86': { label: '86 Diamonds', priceBdt: 165 },
      'ml-172': { label: '172 Diamonds', priceBdt: 325 },
      'ml-257': { label: '257 Diamonds', priceBdt: 485 },
      'ml-706': { label: '706 Diamonds', priceBdt: 1290 },
      'ml-wdp': { label: 'Weekly Diamond Pass', priceBdt: 215 },
    },
  },
  'efootball-coin': {
    title: 'eFootball Coins',
    categoryLabel: 'eFootball',
    isActive: true,
    packages: {
      'ef-130': { label: '130 eFootball Coins', priceBdt: 145 },
      'ef-550': { label: '550 eFootball Coins', priceBdt: 560 },
      'ef-1040': { label: '1040 eFootball Coins', priceBdt: 1080 },
      'ef-2130': { label: '2130 eFootball Coins', priceBdt: 2120 },
    },
  },
  'cod-mobile': {
    title: 'Call of Duty Mobile',
    categoryLabel: 'COD Mobile',
    isActive: true,
    packages: {
      'cod-80': { label: '80 CP', priceBdt: 125 },
      'cod-420': { label: '420 CP', priceBdt: 590 },
      'cod-880': { label: '880 CP', priceBdt: 1170 },
    },
  },
  'clash-of-clans': {
    title: 'Clash of Clans',
    categoryLabel: 'Supercell',
    isActive: true,
    packages: {
      'coc-gp': { label: 'Gold Pass', priceBdt: 795 },
      'coc-500': { label: '500 Gems', priceBdt: 590 },
      'coc-1200': { label: '1200 Gems', priceBdt: 1180 },
    },
  },
  'roblox-topup': {
    title: 'Roblox Robux',
    categoryLabel: 'Roblox',
    isActive: true,
    packages: {
      'rbx-400': { label: '400 Robux', priceBdt: 580 },
      'rbx-800': { label: '800 Robux', priceBdt: 1150 },
      'rbx-1700': { label: '1700 Robux', priceBdt: 2290 },
    },
  },
  'genshin-impact': {
    title: 'Genshin Impact',
    categoryLabel: 'HoYoverse',
    isActive: true,
    packages: {
      'gi-welkin': { label: 'Blessing of the Welkin Moon', priceBdt: 520 },
      'gi-330': { label: '300+30 Genesis Crystals', priceBdt: 530 },
      'gi-1090': { label: '980+110 Genesis Crystals', priceBdt: 1620 },
    },
  },
  'fc-mobile': {
    title: 'FC Mobile Points',
    categoryLabel: 'EA Sports',
    isActive: true,
    packages: {
      'fc-100': { label: '100 FC Points', priceBdt: 125 },
      'fc-500': { label: '500 FC Points', priceBdt: 575 },
      'fc-1050': { label: '1050 FC Points', priceBdt: 1140 },
    },
  },
  'chatgpt-plus': {
    title: 'ChatGPT Plus',
    categoryLabel: 'App Subscription',
    isActive: true,
    packages: {
      'gpt-shared': { label: '1 Month Shared Workspace', priceBdt: 490 },
      'gpt-private': { label: '1 Month Personal Plus', priceBdt: 2150 },
    },
  },
  'netflix-premium': {
    title: 'Netflix 4K UHD',
    categoryLabel: 'App Subscription',
    isActive: true,
    packages: {
      'nf-1m': { label: '1 Month 1 Screen (4K + PIN)', priceBdt: 340 },
      'nf-3m': { label: '3 Months 1 Screen (4K + PIN)', priceBdt: 980 },
    },
  },
  'canva-pro': {
    title: 'Canva Pro',
    categoryLabel: 'App Subscription',
    isActive: true,
    packages: {
      'canva-1y': { label: '1 Year Personal Invite', priceBdt: 199 },
      'canva-3y': { label: '3 Years Edu Pro Invite', priceBdt: 390 },
    },
  },
  'youtube-premium': {
    title: 'YouTube Premium',
    categoryLabel: 'App Subscription',
    isActive: true,
    packages: {
      'yt-1m': { label: '1 Month Family Invite', priceBdt: 165 },
      'yt-6m': { label: '6 Months Individual Plan', priceBdt: 890 },
    },
  },
  'hoichoi-chorki': {
    title: 'Hoichoi & Chorki',
    categoryLabel: 'App Subscription',
    isActive: true,
    packages: {
      'chorki-1m': { label: 'Chorki 1 Month', priceBdt: 99 },
      'hoichoi-3m': { label: 'Hoichoi 3 Months', priceBdt: 299 },
      'ott-combo': { label: 'Chorki + Hoichoi 1 Month Combo', priceBdt: 175 },
    },
  },
  'chamet-bigo-diamond': {
    title: 'Chamet & Bigo Diamonds',
    categoryLabel: 'Social Live',
    isActive: true,
    packages: {
      'ch-6250': { label: '6,250 Chamet Diamonds', priceBdt: 145 },
      'ch-18750': { label: '18,750 Chamet Diamonds', priceBdt: 420 },
      'bg-210': { label: '210 Bigo Diamonds', priceBdt: 475 },
    },
  },
  'tiktok-coins': {
    title: 'TikTok Coins',
    categoryLabel: 'Social Media',
    isActive: true,
    packages: {
      'tt-350': { label: '350 TikTok Coins', priceBdt: 520 },
      'tt-700': { label: '700 TikTok Coins', priceBdt: 1020 },
      'tt-1400': { label: '1400 TikTok Coins', priceBdt: 2010 },
    },
  },
  'fb-page-growth': {
    title: 'FB Page Followers',
    categoryLabel: 'Social Media',
    isActive: true,
    packages: {
      'fb-1k': { label: '1,000 Page Followers', priceBdt: 180 },
      'fb-5k': { label: '5,000 Page Followers', priceBdt: 820 },
    },
  },
  'gp-internet-minute': {
    title: 'Grameenphone Packs',
    categoryLabel: 'Mobile Telecom',
    isActive: true,
    packages: {
      'gp-15gb': { label: '15 GB + 100 Min (30 Days)', priceBdt: 365 },
      'gp-40gb': { label: '40 GB + 400 Min (30 Days)', priceBdt: 585 },
      'gp-200m': { label: '300 Minutes (30 Days)', priceBdt: 195 },
    },
  },
  'robi-airtel-packs': {
    title: 'Robi & Airtel Offers',
    categoryLabel: 'Mobile Telecom',
    isActive: true,
    packages: {
      'ra-25gb': { label: '25 GB + 200 Min (30 Days)', priceBdt: 398 },
      'ra-50gb': { label: '50 GB + 500 Min (30 Days)', priceBdt: 595 },
    },
  },
  'banglalink-packs': {
    title: 'Banglalink Bundles',
    categoryLabel: 'Mobile Telecom',
    isActive: true,
    packages: {
      'bl-20gb': { label: '20 GB + 150 Min (30 Days)', priceBdt: 325 },
      'bl-45gb': { label: '45 GB + 350 Min (30 Days)', priceBdt: 499 },
    },
  },
  'brilliant-aalap-recharge': {
    title: 'Brilliant & Aalap',
    categoryLabel: 'IP Telecom',
    isActive: true,
    packages: {
      'ip-50': { label: '৳50 App Balance', priceBdt: 49 },
      'ip-100': { label: '৳100 App Balance', priceBdt: 97 },
      'ip-500': { label: '৳500 App Balance', priceBdt: 482 },
    },
  },
};

export function jsonResponse(payload, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

export function sanitizeText(value, maxLength = 200) {
  return String(value ?? '')
    .trim()
    .slice(0, maxLength);
}

export function clampQuantity(qty) {
  const n = Math.floor(Number(qty) || 1);
  if (!Number.isFinite(n) || n < 1) return 1;
  if (n > 10) return 10;
  return n;
}

const PLACEHOLDER_CUSTOMER_NAMES = new Set([
  'user',
  'gamer',
  'customer',
  'google user',
  'unknown',
  'guest',
  'n/a',
  'na',
]);

export function isPlaceholderCustomerName(rawName) {
  const trimmed = String(rawName ?? '').trim().toLowerCase();
  if (!trimmed) return true;
  return PLACEHOLDER_CUSTOMER_NAMES.has(trimmed);
}

export function resolveRealCustomerName(...candidates) {
  for (const raw of candidates) {
    const trimmed = String(raw ?? '').trim();
    if (!trimmed) continue;
    if (isPlaceholderCustomerName(trimmed)) continue;
    if (trimmed.includes('*')) continue;
    if (trimmed.toLowerCase() === 'us') continue;
    return trimmed.slice(0, 80);
  }
  return 'Customer';
}

export function maskCustomerName(rawName) {
  const trimmed = String(rawName ?? '').trim();
  if (!trimmed || isPlaceholderCustomerName(trimmed)) return 'Customer';
  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    const single = parts[0];
    return single.length <= 24 ? single : `${single.slice(0, 21)}...`;
  }
  const first = parts[0];
  const lastInitial = parts[parts.length - 1][0]?.toUpperCase() ?? '';
  const combined = lastInitial ? `${first} ${lastInitial}.` : first;
  return combined.length <= 40 ? combined : `${first.slice(0, 34)} ${lastInitial}.`;
}

export function generateOrderNumber(seed = Date.now()) {
  const suffix = String(seed % 1000000).padStart(6, '0');
  const rand = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `JT-${suffix}-${rand}`.slice(0, 32);
}

export function generateDocId(prefix = 'ord') {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function normalizePackagesCollection(rawPackages) {
  const pkgMap = {};
  if (!rawPackages) return pkgMap;
  const list = Array.isArray(rawPackages)
    ? rawPackages
    : typeof rawPackages === 'object'
      ? Object.values(rawPackages)
      : [];
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const id = sanitizeText(raw.id, 64);
    const price = Number(raw.priceBdt ?? raw.price ?? 0);
    if (!id || !Number.isFinite(price) || price <= 0) continue;
    pkgMap[id] = {
      id,
      label: sanitizeText(raw.label || raw.name || id, 100),
      priceBdt: Math.round(price),
      isActive: raw.isActive !== false && raw.active !== false,
      inStock: raw.inStock !== false,
    };
  }
  return pkgMap;
}

/**
 * Resolves authoritative catalog from RTDB `games` (primary), Firestore `catalogProducts` (secondary),
 * and static bundled fallback defaults.
 */
export function resolveServerPackageCatalog(rtdbGames, firestoreCatalogDocs = []) {
  const catalog = {};

  for (const [prodId, def] of Object.entries(DEFAULT_CATALOG_PRICES)) {
    const pkgs = {};
    for (const [pkgId, pkg] of Object.entries(def.packages)) {
      pkgs[pkgId] = {
        id: pkgId,
        label: pkg.label,
        priceBdt: pkg.priceBdt,
        isActive: true,
        inStock: true,
      };
    }
    catalog[prodId] = {
      id: prodId,
      title: def.title,
      categoryLabel: def.categoryLabel,
      isActive: def.isActive,
      packages: pkgs,
    };
  }

  for (const doc of firestoreCatalogDocs || []) {
    if (!doc || typeof doc !== 'object') continue;
    const id = sanitizeText(doc.id, 64);
    if (!id) continue;
    const pkgs = normalizePackagesCollection(doc.packages);
    if (Object.keys(pkgs).length === 0) continue;
    catalog[id] = {
      id,
      title: sanitizeText(doc.title || catalog[id]?.title || id, 100),
      categoryLabel: sanitizeText(doc.categoryLabel || catalog[id]?.categoryLabel || 'Top-Up', 60),
      isActive: doc.isActive !== false,
      packages: pkgs,
    };
  }

  if (rtdbGames && typeof rtdbGames === 'object') {
    const entries = Array.isArray(rtdbGames)
      ? rtdbGames.filter(Boolean).map((g) => [g.id, g])
      : Object.entries(rtdbGames);
    for (const [key, rawGame] of entries) {
      if (!rawGame || typeof rawGame !== 'object') continue;
      const id = sanitizeText(rawGame.id || key, 64);
      if (!id) continue;
      const pkgs = normalizePackagesCollection(rawGame.packages);
      if (Object.keys(pkgs).length === 0 && catalog[id]) {
        catalog[id] = {
          ...catalog[id],
          title: sanitizeText(rawGame.title || catalog[id].title, 100),
          isActive: rawGame.isActive !== false,
        };
        continue;
      }
      if (Object.keys(pkgs).length === 0) continue;
      catalog[id] = {
        id,
        title: sanitizeText(rawGame.title || catalog[id]?.title || id, 100),
        categoryLabel: sanitizeText(rawGame.categoryLabel || catalog[id]?.categoryLabel || 'Top-Up', 60),
        isActive: rawGame.isActive !== false,
        packages: pkgs,
      };
    }
  }

  return catalog;
}

/**
 * Validates submitted cart items against server-resolved catalog prices.
 * Never trusts client-supplied unitPriceBdt or subtotal.
 */
export function validateAndPriceCartItems(items, catalogMap) {
  if (!Array.isArray(items) || items.length === 0) {
    return { valid: false, error: 'Your cart is empty.' };
  }
  if (items.length > 25) {
    return { valid: false, error: 'Too many items in one checkout (maximum 25).' };
  }

  const pricedLines = [];
  let subtotalBdt = 0;

  for (let i = 0; i < items.length; i += 1) {
    const raw = items[i];
    if (!raw || typeof raw !== 'object') {
      return { valid: false, error: `Cart item #${i + 1} is invalid.` };
    }

    const productId = sanitizeText(raw.productId, 64);
    const packageId = sanitizeText(raw.packageId, 64);
    if (!productId || !packageId) {
      return { valid: false, error: `Cart item #${i + 1} is missing product or package ID.` };
    }

    const product = catalogMap[productId];
    if (!product) {
      return { valid: false, error: `Unknown product "${productId}".` };
    }
    if (product.isActive === false) {
      return { valid: false, error: `"${product.title}" is currently unavailable.` };
    }

    const pkg = product.packages[packageId];
    if (!pkg) {
      return { valid: false, error: `Selected package for "${product.title}" is invalid.` };
    }
    if (pkg.isActive === false || pkg.inStock === false) {
      return { valid: false, error: `"${pkg.label}" is currently out of stock.` };
    }

    const quantity = clampQuantity(raw.quantity);
    const unitPriceBdt = Math.max(1, Math.round(Number(pkg.priceBdt)));
    const lineSubtotalBdt = unitPriceBdt * quantity;
    subtotalBdt += lineSubtotalBdt;

    const playerUid = sanitizeText(raw.playerUid || 'Custom Account', 100) || 'Custom Account';
    const zoneId = sanitizeText(raw.zoneId || '', 40);

    let orderDetails;
    if (raw.orderDetails && typeof raw.orderDetails === 'object' && !Array.isArray(raw.orderDetails)) {
      const cleanedEntries = Object.entries(raw.orderDetails)
        .slice(0, 30)
        .map(([k, v]) => [sanitizeText(k, 40), sanitizeText(v, 300)])
        .filter(([k, v]) => k.length > 0 && v.length > 0);
      if (cleanedEntries.length > 0) {
        orderDetails = Object.fromEntries(cleanedEntries);
      }
    }

    pricedLines.push({
      productId,
      productTitle: product.title,
      categoryLabel: product.categoryLabel,
      packageId,
      packageLabel: pkg.label,
      quantity,
      unitPriceBdt,
      lineSubtotalBdt,
      playerUid,
      zoneId,
      orderDetails,
    });
  }

  return {
    valid: true,
    pricedLines,
    subtotalBdt,
  };
}

export function computeServerCouponDiscount({
  couponDoc,
  subtotalBdt,
  userRedemptionCount = 0,
  nowMs = Date.now(),
}) {
  if (!couponDoc) {
    return { valid: false, error: 'Invalid coupon code.' };
  }
  if (couponDoc.active === false) {
    return { valid: false, error: 'This coupon is currently disabled.' };
  }
  if (couponDoc.expiryDate) {
    const expMs = Date.parse(couponDoc.expiryDate);
    if (Number.isFinite(expMs) && nowMs > expMs) {
      return { valid: false, error: 'This coupon has expired.' };
    }
  }
  const usageLimit = Number(couponDoc.usageLimit ?? 0);
  const usedCount = Number(couponDoc.usedCount ?? 0);
  if (usageLimit > 0 && usedCount >= usageLimit) {
    return { valid: false, error: 'This coupon usage limit has been reached.' };
  }
  const perUserLimit = Math.max(1, Number(couponDoc.perUserLimit ?? 1));
  if (userRedemptionCount >= perUserLimit) {
    return { valid: false, error: 'You have already reached the usage limit for this coupon.' };
  }
  const minOrderAmount = Math.max(0, Number(couponDoc.minOrderAmount ?? 0));
  if (subtotalBdt < minOrderAmount) {
    return {
      valid: false,
      error: `Minimum order of ৳${minOrderAmount} required for this coupon.`,
    };
  }

  let discountBdt = 0;
  if (couponDoc.type === 'percent') {
    discountBdt = Math.round((subtotalBdt * Number(couponDoc.value ?? 0)) / 100);
    const maxDiscount = Number(couponDoc.maxDiscount ?? 0);
    if (maxDiscount > 0) {
      discountBdt = Math.min(discountBdt, Math.round(maxDiscount));
    }
  } else {
    discountBdt = Math.round(Number(couponDoc.value ?? 0));
  }

  discountBdt = Math.max(0, Math.min(subtotalBdt, discountBdt));

  return {
    valid: true,
    couponCode: String(couponDoc.code || '').toUpperCase(),
    discountBdt,
    nextUsedCount: usedCount + 1,
  };
}

export function allocateDiscountAcrossLines(pricedLines, totalDiscountBdt) {
  const safeDiscount = Math.max(0, Math.round(Number(totalDiscountBdt) || 0));
  const totalSubtotal = pricedLines.reduce((sum, l) => sum + l.lineSubtotalBdt, 0);

  if (safeDiscount === 0 || totalSubtotal <= 0 || pricedLines.length === 0) {
    return pricedLines.map((line) => ({
      ...line,
      discountBdt: 0,
      finalAmountBdt: line.lineSubtotalBdt,
    }));
  }

  const boundedDiscount = Math.min(safeDiscount, totalSubtotal);
  let allocatedSoFar = 0;

  const lines = pricedLines.map((line) => {
    const share = Math.floor((line.lineSubtotalBdt * boundedDiscount) / totalSubtotal);
    const clampedShare = Math.min(line.lineSubtotalBdt, share);
    allocatedSoFar += clampedShare;
    return {
      ...line,
      discountBdt: clampedShare,
      finalAmountBdt: Math.max(0, line.lineSubtotalBdt - clampedShare),
    };
  });

  let remainder = boundedDiscount - allocatedSoFar;
  for (let i = 0; i < lines.length && remainder > 0; i += 1) {
    const capacity = lines[i].finalAmountBdt;
    if (capacity > 0) {
      const extra = Math.min(capacity, remainder);
      lines[i].discountBdt += extra;
      lines[i].finalAmountBdt -= extra;
      remainder -= extra;
    }
  }

  return lines;
}

export function buildEmonPayCreatePayload({
  cusName,
  cusEmail,
  amount,
  orderId,
  origin,
  type = 'order',
}) {
  const cleanOrigin = String(origin || '').replace(/\/+$/, '');
  const cleanOrderId = encodeURIComponent(orderId);
  return {
    cus_name: sanitizeText(cusName || 'Customer', 80) || 'Customer',
    cus_email: sanitizeText(cusEmail || 'customer@jolditopup.com', 120) || 'customer@jolditopup.com',
    amount: Math.round(Number(amount)),
    success_url: `${cleanOrigin}/payment/success?orderId=${cleanOrderId}${type === 'deposit' ? '&type=deposit' : ''}`,
    cancel_url: `${cleanOrigin}/${type === 'deposit' ? 'wallet' : 'checkout'}`,
    webhook_url: `${cleanOrigin}/api/emonpay/webhook`,
    metadata: {
      order_id: orderId,
      ...(type === 'deposit' ? { type } : {}),
    },
  };
}

export const WALLET_DEPOSIT_DEFAULT_MIN_BDT = 100;
export const WALLET_DEPOSIT_MAX_BDT = 50000;
export const WALLET_BALANCE_CAP_BDT = 500000; // matches firestore.rules
export const MAX_ORDER_AMOUNT_BDT = 200000; // matches firestore.rules

/**
 * Strictly validates that submitted cart quantities are integers between 1 and 10
 * without silently clamping negative/zero/huge values.
 */
export function validateOrderQuantitiesStrict(items) {
  if (!Array.isArray(items) || items.length === 0) {
    return { valid: false, error: 'Your cart is empty.' };
  }
  for (let i = 0; i < items.length; i += 1) {
    const raw = items[i];
    if (!raw || typeof raw !== 'object') {
      return { valid: false, error: `Cart item #${i + 1} is invalid.` };
    }
    if (raw.quantity !== undefined && raw.quantity !== null) {
      const qty = Number(raw.quantity);
      if (!Number.isInteger(qty) || qty < 1 || qty > 10) {
        return {
          valid: false,
          error: `Invalid quantity for cart item #${i + 1}. Quantity must be between 1 and 10.`,
        };
      }
    }
  }
  return { valid: true };
}

/**
 * Rejects orders if the client explicitly supplied tampered item-level price fields
 * that disagree with the authoritative catalog pricing.
 * Normal clients omit these fields and are priced strictly from the catalog.
 */
export function validateSubmittedItemPrices(rawItems, pricedLines) {
  for (let i = 0; i < pricedLines.length; i += 1) {
    const raw = rawItems?.[i];
    const line = pricedLines[i];
    if (!raw || typeof raw !== 'object') continue;

    for (const key of ['unitPriceBdt', 'priceBdt', 'price']) {
      if (raw[key] !== undefined && raw[key] !== null) {
        const submitted = Number(raw[key]);
        if (!Number.isFinite(submitted) || submitted <= 0 || Math.abs(submitted - line.unitPriceBdt) > 0.01) {
          return {
            valid: false,
            error: `Price mismatch for "${line.productTitle}". Please refresh your cart and try again.`,
          };
        }
      }
    }

    for (const key of ['amountBdt', 'lineSubtotalBdt']) {
      if (raw[key] !== undefined && raw[key] !== null) {
        const submitted = Number(raw[key]);
        if (!Number.isFinite(submitted) || submitted <= 0 || Math.abs(submitted - line.lineSubtotalBdt) > 0.01) {
          return {
            valid: false,
            error: `Line total mismatch for "${line.productTitle}". Please refresh your cart and try again.`,
          };
        }
      }
    }
  }
  return { valid: true };
}

/**
 * Rejects orders if the client explicitly supplied tampered top-level total or discount fields
 * that disagree with the server-calculated authoritative values.
 */
export function validateSubmittedOrderTotals(body, { subtotalBdt, totalPayableBdt, totalDiscountBdt }) {
  if (!body || typeof body !== 'object') return { valid: true };

  if (body.subtotalBdt !== undefined && body.subtotalBdt !== null) {
    const submitted = Number(body.subtotalBdt);
    if (!Number.isFinite(submitted) || submitted <= 0 || Math.abs(submitted - subtotalBdt) > 0.01) {
      return {
        valid: false,
        error: 'Submitted subtotal does not match catalog pricing. Please refresh and try again.',
      };
    }
  }

  for (const key of ['totalBdt', 'totalPayableBdt', 'amountBdt']) {
    if (body[key] !== undefined && body[key] !== null) {
      const submitted = Number(body[key]);
      if (!Number.isFinite(submitted) || submitted <= 0 || Math.abs(submitted - totalPayableBdt) > 0.01) {
        return {
          valid: false,
          error: 'Submitted order total does not match authoritative pricing. Please refresh and try again.',
        };
      }
    }
  }

  for (const key of ['discountBdt', 'totalDiscountBdt']) {
    if (body[key] !== undefined && body[key] !== null) {
      const submitted = Number(body[key]);
      if (!Number.isFinite(submitted) || submitted < 0 || Math.abs(submitted - totalDiscountBdt) > 0.01) {
        return {
          valid: false,
          error: 'Submitted discount does not match the applied coupon. Please refresh and try again.',
        };
      }
    }
  }

  return { valid: true };
}

export function validateDepositAmount(rawAmount, limits) {
  const whole = (v, fallback) =>
    Number.isInteger(v) && v >= 1 && v <= WALLET_BALANCE_CAP_BDT ? v : fallback;
  const min = whole(limits?.minAmount, WALLET_DEPOSIT_DEFAULT_MIN_BDT);
  const max = whole(limits?.maxAmount, WALLET_DEPOSIT_MAX_BDT);
  const amount = Number(rawAmount);
  if (!Number.isInteger(amount) || amount < min || amount > max) {
    return { valid: false, error: `Enter a whole amount between ৳${min} and ৳${max}.` };
  }
  return { valid: true, amount };
}

function parseMetadataObject(rawMeta) {
  if (rawMeta && typeof rawMeta === 'object' && !Array.isArray(rawMeta)) {
    return { obj: rawMeta, type: 'object' };
  }
  if (typeof rawMeta === 'string') {
    const trimmed = rawMeta.trim();
    if (trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return { obj: parsed, type: 'json-string' };
        }
      } catch {
        return { obj: {}, type: 'unparseable-string' };
      }
    }
    return { obj: {}, type: trimmed ? 'string' : 'empty' };
  }
  return { obj: {}, type: rawMeta === undefined || rawMeta === null ? 'missing' : typeof rawMeta };
}

function resolveOrderRefFromSources({ meta, nested, root, transactionId }) {
  const candidates = [
    ['metadata.order_id', meta.order_id],
    ['metadata.orderId', meta.orderId],
    ['metadata.cus_order_id', meta.cus_order_id],
    ['metadata.order_ref', meta.order_ref],
    ['metadata.orderRef', meta.orderRef],
    ['metadata.ref', meta.ref],
    ['metadata.reference', meta.reference],
    ['metadata.custom_id', meta.custom_id],
    ['data.order_id', nested.order_id],
    ['data.orderId', nested.orderId],
    ['data.cus_order_id', nested.cus_order_id],
    ['data.order_ref', nested.order_ref],
    ['data.orderRef', nested.orderRef],
    ['data.ref', nested.ref],
    ['data.reference', nested.reference],
    ['data.custom_id', nested.custom_id],
    ['order_id', root.order_id],
    ['orderId', root.orderId],
    ['cus_order_id', root.cus_order_id],
    ['order_ref', root.order_ref],
    ['orderRef', root.orderRef],
    ['ref', root.ref],
    ['reference', root.reference],
    ['custom_id', root.custom_id],
  ];

  for (const [source, value] of candidates) {
    const clean = sanitizeText(value, 128);
    if (clean) return { orderId: clean, orderIdSource: source };
  }

  // Only treat invoice_id as an order reference when it is distinct from the gateway transactionId.
  const invoiceCandidates = [
    ['metadata.invoice_id', meta.invoice_id],
    ['metadata.invoiceId', meta.invoiceId],
    ['data.invoice_id', nested.invoice_id],
    ['data.invoiceId', nested.invoiceId],
    ['invoice_id', root.invoice_id],
    ['invoiceId', root.invoiceId],
  ];
  for (const [source, value] of invoiceCandidates) {
    const clean = sanitizeText(value, 128);
    if (clean && clean !== transactionId) {
      return { orderId: clean, orderIdSource: source };
    }
  }

  return { orderId: '', orderIdSource: '' };
}

export function extractCreateTransactionId(raw) {
  const root = raw && typeof raw === 'object' ? raw : {};
  const nested =
    root.data && typeof root.data === 'object' && !Array.isArray(root.data)
      ? root.data
      : root;
  return sanitizeText(
    nested.transaction_id ??
      nested.transactionId ??
      nested.payment_id ??
      nested.paymentId ??
      nested.trx_id ??
      nested.trxId ??
      nested.invoice_id ??
      nested.invoiceId ??
      root.transaction_id ??
      root.transactionId ??
      root.payment_id ??
      root.paymentId ??
      root.trx_id ??
      root.trxId ??
      root.invoice_id ??
      root.invoiceId ??
      '',
    120
  );
}

export function extractVerifyFields(raw) {
  const root = raw && typeof raw === 'object' ? raw : {};
  const hasNestedData = Boolean(
    root.data && typeof root.data === 'object' && !Array.isArray(root.data)
  );
  const nested = hasNestedData ? root.data : root;

  const statusRaw =
    nested.status ?? root.status ?? nested.payment_status ?? root.payment_status ?? '';
  const status = String(statusRaw).trim().toUpperCase();

  const transactionId = sanitizeText(
    nested.transaction_id ??
      nested.transactionId ??
      nested.trx_id ??
      nested.trxId ??
      nested.payment_id ??
      nested.paymentId ??
      root.transaction_id ??
      root.transactionId ??
      root.payment_id ??
      root.paymentId ??
      '',
    120
  );

  const amountNum = Number(
    nested.amount ??
      nested.paid_amount ??
      nested.paidAmount ??
      root.amount ??
      root.paid_amount ??
      root.paidAmount ??
      NaN
  );

  const nestedMetaParsed = parseMetadataObject(nested.metadata);
  const rootMetaParsed = parseMetadataObject(root.metadata);
  const metaParsed =
    Object.keys(nestedMetaParsed.obj).length > 0
      ? nestedMetaParsed
      : Object.keys(rootMetaParsed.obj).length > 0
        ? rootMetaParsed
        : nestedMetaParsed.type !== 'missing'
          ? nestedMetaParsed
          : rootMetaParsed;
  const meta = metaParsed.obj;

  const { orderId, orderIdSource } = resolveOrderRefFromSources({
    meta,
    nested: hasNestedData ? root.data : {},
    root,
    transactionId,
  });

  const paymentMethodLabel = sanitizeText(
    nested.payment_method ?? nested.paymentMethod ?? root.payment_method ?? 'emonpay',
    64
  );

  return {
    status,
    transactionId,
    amount: Number.isFinite(amountNum) ? amountNum : NaN,
    orderId,
    orderIdSource,
    metadataType: metaParsed.type,
    metadataKeys: Object.keys(meta),
    paymentMethodLabel,
  };
}

export function summarizeVerifyPayload(raw) {
  const root = raw && typeof raw === 'object' ? raw : {};
  const hasNestedData = Boolean(
    root.data && typeof root.data === 'object' && !Array.isArray(root.data)
  );
  const parsed = extractVerifyFields(raw);
  return {
    topLevelFields: Object.keys(root).join(','),
    dataFields: hasNestedData ? Object.keys(root.data).join(',') : '(none)',
    metadataType: parsed.metadataType,
    metadataFields: parsed.metadataKeys.join(',') || '(none)',
    status: parsed.status || 'UNKNOWN',
    amount: Number.isFinite(parsed.amount) ? parsed.amount : null,
    hasOrderId: Boolean(parsed.orderId),
    orderIdSource: parsed.orderIdSource || '(none)',
    hasTransactionId: Boolean(parsed.transactionId),
  };
}

export function validateEmonPayVerifyResult(
  rawVerifyResponse,
  {
    expectedAmount,
    expectedOrderId,
    expectedTransactionId = '',
    allowMissingOrderIdFallback = false,
  } = {}
) {
  const parsed = extractVerifyFields(rawVerifyResponse);

  if (parsed.status !== 'COMPLETED') {
    return {
      ok: false,
      reason: 'STATUS_NOT_COMPLETED',
      status: parsed.status || 'UNKNOWN',
      error: `Payment is not completed (gateway status: ${parsed.status || 'UNKNOWN'}).`,
      parsed,
    };
  }

  if (!Number.isFinite(parsed.amount) || parsed.amount <= 0) {
    return {
      ok: false,
      reason: 'INVALID_AMOUNT',
      status: parsed.status,
      error: 'Gateway returned an invalid paid amount.',
      parsed,
    };
  }

  if (
    typeof expectedAmount === 'number' &&
    Number.isFinite(expectedAmount) &&
    Math.abs(parsed.amount - expectedAmount) > 0.01
  ) {
    return {
      ok: false,
      reason: 'AMOUNT_MISMATCH',
      status: parsed.status,
      error: `Paid amount (${parsed.amount}) does not match expected order total (${expectedAmount}).`,
      parsed,
    };
  }

  let usedOrderIdFallback = false;
  if (expectedOrderId) {
    if (parsed.orderId && parsed.orderId !== expectedOrderId) {
      return {
        ok: false,
        reason: 'ORDER_ID_MISMATCH',
        status: parsed.status,
        error: 'Verified transaction order ID does not match the requested order.',
        parsed,
      };
    }

    if (!parsed.orderId) {
      if (!allowMissingOrderIdFallback) {
        return {
          ok: false,
          reason: 'ORDER_ID_MISMATCH',
          status: parsed.status,
          error: 'Verified transaction order ID does not match the requested order.',
          parsed,
        };
      }

      const storedTxnId = sanitizeText(expectedTransactionId, 120);
      if (!storedTxnId) {
        return {
          ok: false,
          reason: 'MISSING_ORDER_ID_NO_STORED_TXN',
          status: parsed.status,
          error:
            'EmonPay did not return an order reference and no create-time transaction ID is stored to verify this payment safely.',
          parsed,
        };
      }
      if (!parsed.transactionId || parsed.transactionId !== storedTxnId) {
        return {
          ok: false,
          reason: 'TRANSACTION_ID_MISMATCH',
          status: parsed.status,
          error: 'Verified transaction ID does not match the transaction created for this order.',
          parsed,
        };
      }
      usedOrderIdFallback = true;
    }
  }

  return {
    ok: true,
    status: parsed.status,
    paidAmount: Math.round(parsed.amount * 100) / 100,
    transactionId: parsed.transactionId,
    orderId: parsed.orderId || expectedOrderId || '',
    usedOrderIdFallback,
    orderIdSource: usedOrderIdFallback ? 'fallback:txnId+amount' : parsed.orderIdSource,
    parsed,
  };
}

export function extractWebhookTransactionId(body) {
  if (!body || typeof body !== 'object') return '';
  const data =
    body.data && typeof body.data === 'object' ? body.data : body;
  return sanitizeText(
    data.transaction_id ??
      data.transactionId ??
      data.trx_id ??
      data.trxId ??
      data.invoice_id ??
      body.transaction_id ??
      body.transactionId ??
      '',
    120
  );
}

export function extractWebhookOrderId(body) {
  if (!body || typeof body !== 'object') return '';
  const nested =
    body.data && typeof body.data === 'object' && !Array.isArray(body.data)
      ? body.data
      : {};
  const nestedMeta = parseMetadataObject(nested.metadata).obj;
  const rootMeta = parseMetadataObject(body.metadata).obj;
  const meta = Object.keys(nestedMeta).length > 0 ? nestedMeta : rootMeta;
  const transactionId = extractWebhookTransactionId(body);
  return resolveOrderRefFromSources({
    meta,
    nested,
    root: body,
    transactionId,
  }).orderId;
}
