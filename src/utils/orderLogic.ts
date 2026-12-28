import type {
  CategoryId,
  FeedItem,
  PaymentGatewayType,
  PaymentMethodId,
  StoreCategory,
  TopupPackage,
  TopupProduct,
} from '../types/store';

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export function validatePlayerInput(
  product: TopupProduct,
  playerUid: string,
  zoneId = ''
): ValidationResult {
  const trimmed = playerUid.trim();
  if (!trimmed) {
    return { valid: false, error: `Please enter your ${product.inputLabel}.` };
  }

  if (product.inputKind === 'uid' || product.inputKind === 'uid_zone') {
    if (trimmed.length < 4 || trimmed.length > 32) {
      return {
        valid: false,
        error: `${product.inputLabel} must be between 4 and 32 characters.`,
      };
    }
    if (product.id.startsWith('ff-') || product.id.startsWith('pubg-')) {
      if (!/^\d{5,15}$/.test(trimmed)) {
        return {
          valid: false,
          error: `${product.inputLabel} must contain 5 to 15 digits only.`,
        };
      }
    }
  }

  if (product.inputKind === 'uid_zone') {
    const trimmedZone = zoneId.trim();
    if (!trimmedZone) {
      return {
        valid: false,
        error: `Please enter your ${product.secondaryInputLabel ?? 'Zone ID'}.`,
      };
    }
  }

  if (product.inputKind === 'phone') {
    const normalized = trimmed.replace(/[\s-]/g, '');
    if (!/^0\d{10}$/.test(normalized)) {
      return {
        valid: false,
        error: 'Enter a valid 11-digit Bangladesh phone number starting with 01.',
      };
    }
  }

  if (product.inputKind === 'email') {
    if (trimmed.length < 3 || trimmed.length > 100) {
      return {
        valid: false,
        error: `Please enter a valid ${product.inputLabel}.`,
      };
    }
  }

  return { valid: true };
}

export function validatePayment(
  method: PaymentMethodId,
  orderTotalBdt: number,
  walletBalance: number,
  senderNumber: string,
  trxId: string,
  methodType?: PaymentGatewayType
): ValidationResult {
  const resolvedType: PaymentGatewayType =
    methodType ??
    (method === 'wallet'
      ? 'wallet'
      : method === 'bank_transfer' || method.includes('bank')
        ? 'bank'
        : method === 'bangla_qr' || method.includes('qr')
          ? 'qr'
          : 'mfs');

  if (method === 'emonpay') {
    return { valid: true };
  }

  if (method === 'wallet' || resolvedType === 'wallet') {
    if (walletBalance < orderTotalBdt) {
      return {
        valid: false,
        error: `Insufficient wallet balance (৳${walletBalance.toLocaleString('en-US')}). Please add money or choose another payment method.`,
      };
    }
    return { valid: true };
  }

  const cleanSender = senderNumber.trim().replace(/[\s-]/g, '');
  if (resolvedType === 'bank' || resolvedType === 'qr') {
    if (!/^[a-zA-Z0-9+]{6,32}$/.test(cleanSender)) {
      return {
        valid: false,
        error:
          resolvedType === 'bank'
            ? 'Enter the sender bank account or mobile number (6–32 characters).'
            : 'Enter the sender mobile or bank account number (6–32 characters).',
      };
    }
  } else if (!/^01\d{9}$/.test(cleanSender)) {
    return {
      valid: false,
      error: 'Enter the 11-digit sender mobile number (e.g. 017XXXXXXXX).',
    };
  }

  const cleanTrx = trxId.trim();
  if (!/^[a-zA-Z0-9_-]{4,32}$/.test(cleanTrx)) {
    return {
      valid: false,
      error: 'Enter a valid Transaction ID (4–32 letters or numbers).',
    };
  }

  return { valid: true };
}

export function validateMinOrderAmount(
  orderTotalBdt: number,
  minOrderAmountBdt = 1
): ValidationResult {
  const safeMin = Math.max(1, Math.round(minOrderAmountBdt));
  if (!Number.isFinite(orderTotalBdt) || orderTotalBdt < safeMin) {
    return {
      valid: false,
      error: `Minimum order amount is ${formatBdt(safeMin)}. Increase quantity or select a higher package.`,
    };
  }
  return { valid: true };
}

export function validateDepositInput(
  amountBdt: number,
  senderNumber: string,
  trxId: string,
  minAmountBdt = 10,
  channelType: PaymentGatewayType = 'mfs',
  maxAmountBdt = 50000
): ValidationResult {
  const safeMin = Math.max(1, Math.min(500000, Math.round(minAmountBdt)));
  const safeMax = Math.max(safeMin, Math.min(500000, Math.round(maxAmountBdt)));
  if (!Number.isFinite(amountBdt) || amountBdt < safeMin || amountBdt > safeMax) {
    return {
      valid: false,
      error: `Deposit amount must be between ${formatBdt(safeMin)} and ${formatBdt(safeMax)}.`,
    };
  }

  const cleanPhone = senderNumber.trim().replace(/[\s-]/g, '');
  if (channelType === 'bank' || channelType === 'qr') {
    if (!/^[a-zA-Z0-9+]{6,32}$/.test(cleanPhone)) {
      return {
        valid: false,
        error: 'Enter a valid sender account or mobile number (6–32 characters).',
      };
    }
  } else if (!/^01\d{9}$/.test(cleanPhone)) {
    return {
      valid: false,
      error: 'Enter a valid 11-digit sender number (e.g. 017XXXXXXXX).',
    };
  }

  const cleanTrx = trxId.trim();
  if (!/^[a-zA-Z0-9_-]{4,32}$/.test(cleanTrx)) {
    return {
      valid: false,
      error: 'Enter a valid Transaction ID (at least 4 characters).',
    };
  }

  return { valid: true };
}

export function computeWalletDeduction(
  currentBalance: number,
  payableBdt: number
): { ok: true; nextBalance: number } | { ok: false; error: string } {
  if (!Number.isFinite(currentBalance) || !Number.isFinite(payableBdt) || payableBdt < 0) {
    return { ok: false, error: 'Invalid wallet balance or order total.' };
  }
  if (currentBalance < payableBdt) {
    return { ok: false, error: 'Insufficient wallet balance.' };
  }
  const nextBalance = Math.max(
    0,
    Math.round((currentBalance - payableBdt) * 100) / 100
  );
  return { ok: true, nextBalance };
}

export function calculateOrderTotal(pkg: TopupPackage, quantity = 1): number {
  const safeQty = Math.max(1, Math.min(10, Math.floor(quantity)));
  return pkg.priceBdt * safeQty;
}

export function doesProductMatchCategory(
  product: Pick<TopupProduct, 'category' | 'categoryLabel'>,
  selectedCategory: CategoryId,
  categories?: StoreCategory[]
): boolean {
  const target = (selectedCategory || '').trim().toLowerCase();
  if (!target || target === 'all') return true;

  const prodCat = (product.category || '').trim().toLowerCase();
  const prodLabel = (product.categoryLabel || '').trim().toLowerCase();

  if (prodCat === target || prodLabel === target) {
    return true;
  }

  const matchedCategory = categories?.find(
    (c) =>
      c.slug.trim().toLowerCase() === target ||
      c.id.trim().toLowerCase() === target ||
      c.name.trim().toLowerCase() === target
  );

  if (!matchedCategory) return false;

  const catSlug = matchedCategory.slug.trim().toLowerCase();
  const catId = matchedCategory.id.trim().toLowerCase();
  const catName = matchedCategory.name.trim().toLowerCase();

  return (
    prodCat === catSlug ||
    prodCat === catId ||
    prodCat === catName ||
    prodLabel === catName
  );
}

export function filterProducts(
  products: TopupProduct[],
  category: CategoryId,
  searchQuery: string,
  categories?: StoreCategory[]
): TopupProduct[] {
  const q = searchQuery.trim().toLowerCase();
  return products.filter((item) => {
    const matchesCategory = doesProductMatchCategory(item, category, categories);
    if (!matchesCategory) return false;
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.subtitle.toLowerCase().includes(q) ||
      item.categoryLabel.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      item.slug.toLowerCase().includes(q) ||
      item.packages.some((pkg) => pkg.label.toLowerCase().includes(q))
    );
  });
}

export function generateOrderNumber(seed = Date.now()): string {
  const num = 10000 + (Math.abs(seed) % 89999);
  return `JT-${num}`;
}

export function generateDepositNumber(seed = Date.now()): string {
  const num = 10000 + (Math.abs(seed) % 89999);
  return `DP-${num}`;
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

export function isPlaceholderCustomerName(name: string | null | undefined): boolean {
  const trimmed = String(name ?? '').trim().toLowerCase();
  if (!trimmed) return true;
  return PLACEHOLDER_CUSTOMER_NAMES.has(trimmed);
}

export function isBrokenFeedAlias(alias: string | null | undefined): boolean {
  const trimmed = String(alias ?? '').trim();
  if (isPlaceholderCustomerName(trimmed)) return true;
  if (trimmed.includes('*')) return true;
  if (trimmed.length <= 2) return true;
  return false;
}

export function resolveRealCustomerName(
  ...candidates: Array<string | null | undefined>
): string {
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

export function resolveFeedCustomerAlias(alias: string | null | undefined): string {
  const trimmed = String(alias ?? '').trim();
  if (!trimmed || isPlaceholderCustomerName(trimmed)) return 'Customer';
  if (trimmed.includes('*') || trimmed.toLowerCase() === 'us') return 'Customer';
  if (trimmed.length <= 24) return trimmed;
  return `${trimmed.slice(0, 21)}...`;
}

export function maskCustomerName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return 'Customer';
  if (trimmed.length <= 24) return trimmed;
  return `${trimmed.slice(0, 21)}...`;
}

export function formatBdt(amount: number): string {
  return `৳${amount.toLocaleString('en-US')}`;
}

export function selectLatestFeedItems(
  items: FeedItem[],
  limitCount = 10
): FeedItem[] {
  const seenKeys = new Set<string>();
  const deduped: FeedItem[] = [];

  for (const item of items) {
    const dedupeKey = item.orderId ? `order:${item.orderId}` : `feed:${item.id}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);
    deduped.push(item);
  }

  return deduped
    .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
    .slice(0, Math.max(0, limitCount));
}

export function selectLatestCompletedFeedItems(
  items: FeedItem[],
  limitCount = 10
): FeedItem[] {
  return selectLatestFeedItems(
    items.filter((item) => item.status === 'Completed'),
    limitCount
  );
}
