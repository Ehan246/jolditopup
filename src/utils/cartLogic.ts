import type {
  CartItem,
  CartState,
  CartTotals,
  CouponDefinition,
  CouponRecord,
  CouponUsageRecord,
  TopupPackage,
  TopupProduct,
} from '../types/store';
import { validateDynamicCoupon } from './couponLogic';

export const CART_STORAGE_KEY = 'jolditopup_cart_v2';
const CART_OWNER_KEY = 'jolditopup_cart_owner';
const LEGACY_CART_KEY = 'jolditopup_cart_v1';

/** True when the cart on this device belongs to a different (or signed-out) account. */
export function shouldDiscardCart(ownerUid: string | null, currentUid: string | null): boolean {
  return Boolean(ownerUid) && ownerUid !== currentUid;
}

export function getCartOwner(): string | null {
  try {
    return window.localStorage.getItem(CART_OWNER_KEY);
  } catch {
    return null;
  }
}

export function setCartOwner(uid: string | null): void {
  try {
    window.localStorage.removeItem(LEGACY_CART_KEY);
    if (uid) window.localStorage.setItem(CART_OWNER_KEY, uid);
    else window.localStorage.removeItem(CART_OWNER_KEY);
  } catch {
    // Ignore storage unavailability
  }
}
export const MAX_CART_ITEMS = 25;
export const MAX_ITEM_QUANTITY = 10;

export const DEFAULT_COUPONS: CouponDefinition[] = [
  {
    code: 'JOLDI10',
    label: '10% OFF',
    description: '10% instant discount on orders ৳200+ (up to ৳500 off)',
    type: 'percent',
    value: 10,
    minSubtotalBdt: 200,
    maxDiscountBdt: 500,
  },
  {
    code: 'SAVE50',
    label: '৳50 OFF',
    description: 'Flat ৳50 off on orders ৳500+',
    type: 'fixed',
    value: 50,
    minSubtotalBdt: 500,
  },
  {
    code: 'WELCOME15',
    label: '15% OFF',
    description: '15% off on orders ৳300+ (up to ৳300 off)',
    type: 'percent',
    value: 15,
    minSubtotalBdt: 300,
    maxDiscountBdt: 300,
  },
  {
    code: 'GAMER5',
    label: '5% OFF',
    description: '5% off on orders ৳50+ (up to ৳250 off)',
    type: 'percent',
    value: 5,
    minSubtotalBdt: 50,
    maxDiscountBdt: 250,
  },
];

export function createEmptyCartState(): CartState {
  return {
    items: [],
    couponCode: '',
    updatedAtMs: 0,
  };
}

export function clampQuantity(qty: number): number {
  if (!Number.isFinite(qty)) return 1;
  return Math.max(1, Math.min(MAX_ITEM_QUANTITY, Math.floor(qty)));
}

export function normalizeCouponCode(rawCode: string): string {
  return (rawCode || '').trim().toUpperCase().slice(0, 32);
}

export function buildCartItemId(
  productId: string,
  packageId: string,
  playerUid: string,
  zoneId: string,
  orderDetails?: Record<string, string>
): string {
  const detailsKey = orderDetails
    ? Object.entries(orderDetails)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${k.trim()}=${v.trim()}`)
        .join('&')
    : '';
  const raw = [
    productId.trim(),
    packageId.trim(),
    playerUid.trim().toLowerCase(),
    zoneId.trim().toLowerCase(),
    detailsKey,
  ].join('::');
  // Create deterministic compact ID safe across storage & UI keys
  let hash = 5381;
  for (let i = 0; i < raw.length; i += 1) {
    hash = ((hash << 5) + hash + raw.charCodeAt(i)) | 0;
  }
  const safeProd = productId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'item';
  return `${safeProd}_${Math.abs(hash).toString(36)}`;
}

export function createCartItemFromSelection(params: {
  product: TopupProduct;
  pkg: TopupPackage;
  quantity: number;
  playerUid: string;
  zoneId?: string;
  customerName?: string;
  orderDetails?: Record<string, string>;
  nowMs?: number;
}): CartItem {
  const cleanUid = (params.playerUid || '').trim().slice(0, 100);
  const cleanZone = (params.zoneId || '').trim().slice(0, 40);
  const cleanDetails =
    params.orderDetails && Object.keys(params.orderDetails).length > 0
      ? Object.fromEntries(
          Object.entries(params.orderDetails).map(([k, v]) => [
            k.slice(0, 40),
            String(v ?? '').slice(0, 300),
          ])
        )
      : undefined;

  return {
    id: buildCartItemId(
      params.product.id,
      params.pkg.id,
      cleanUid,
      cleanZone,
      cleanDetails
    ),
    productId: params.product.id.slice(0, 64),
    productTitle: params.product.title.slice(0, 100),
    categoryLabel: params.product.categoryLabel.slice(0, 60),
    deliverySpeed: params.product.deliverySpeed.slice(0, 60),
    imageUrl: params.product.imageUrl ? params.product.imageUrl.slice(0, 500) : undefined,
    accentFrom: params.product.accentFrom.slice(0, 24),
    accentTo: params.product.accentTo.slice(0, 24),
    iconKey: params.product.iconKey,
    packageId: params.pkg.id.slice(0, 64),
    packageLabel: params.pkg.label.slice(0, 100),
    unitPriceBdt: Math.max(1, Math.round(Number(params.pkg.priceBdt) || 0)),
    quantity: clampQuantity(params.quantity),
    playerUid: cleanUid || 'Custom Account',
    zoneId: cleanZone,
    customerName: params.customerName?.trim().slice(0, 80) || undefined,
    orderDetails: cleanDetails,
    addedAtMs: params.nowMs ?? Date.now(),
  };
}

export function addItemToCartState(
  state: CartState,
  newItem: CartItem,
  nowMs = Date.now()
): CartState {
  const existingIdx = state.items.findIndex((item) => item.id === newItem.id);
  let nextItems: CartItem[];

  if (existingIdx >= 0) {
    nextItems = state.items.map((item, idx) =>
      idx === existingIdx
        ? {
            ...item,
            unitPriceBdt: newItem.unitPriceBdt,
            quantity: clampQuantity(item.quantity + newItem.quantity),
            customerName: newItem.customerName || item.customerName,
          }
        : item
    );
  } else {
    nextItems = [newItem, ...state.items].slice(0, MAX_CART_ITEMS);
  }

  return {
    items: nextItems,
    couponCode: state.couponCode,
    updatedAtMs: nowMs,
  };
}

export function updateCartItemQty(
  state: CartState,
  itemId: string,
  nextQty: number,
  nowMs = Date.now()
): CartState {
  const safeQty = clampQuantity(nextQty);
  return {
    ...state,
    items: state.items.map((item) =>
      item.id === itemId ? { ...item, quantity: safeQty } : item
    ),
    updatedAtMs: nowMs,
  };
}

export function removeCartItemById(
  state: CartState,
  itemId: string,
  nowMs = Date.now()
): CartState {
  const nextItems = state.items.filter((item) => item.id !== itemId);
  return {
    items: nextItems,
    couponCode: nextItems.length === 0 ? '' : state.couponCode,
    updatedAtMs: nowMs,
  };
}

export function sanitizeCartItem(raw: unknown): CartItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const productId = typeof obj.productId === 'string' ? obj.productId.trim().slice(0, 64) : '';
  const productTitle = typeof obj.productTitle === 'string' ? obj.productTitle.trim().slice(0, 100) : '';
  const packageId = typeof obj.packageId === 'string' ? obj.packageId.trim().slice(0, 64) : '';
  const packageLabel = typeof obj.packageLabel === 'string' ? obj.packageLabel.trim().slice(0, 100) : '';
  const unitPriceBdt = Number(obj.unitPriceBdt);

  if (!productId || !productTitle || !packageId || !packageLabel) return null;
  if (!Number.isFinite(unitPriceBdt) || unitPriceBdt <= 0) return null;

  const cleanDetails =
    obj.orderDetails && typeof obj.orderDetails === 'object' && !Array.isArray(obj.orderDetails)
      ? Object.fromEntries(
          Object.entries(obj.orderDetails as Record<string, unknown>)
            .slice(0, 20)
            .map(([k, v]) => [k.slice(0, 40), String(v ?? '').slice(0, 300)])
        )
      : undefined;

  const playerUid =
    typeof obj.playerUid === 'string' && obj.playerUid.trim()
      ? obj.playerUid.trim().slice(0, 100)
      : 'Custom Account';
  const zoneId = typeof obj.zoneId === 'string' ? obj.zoneId.trim().slice(0, 40) : '';
  const id =
    typeof obj.id === 'string' && obj.id.trim()
      ? obj.id.trim().slice(0, 64)
      : buildCartItemId(productId, packageId, playerUid, zoneId, cleanDetails);

  const validIconKeys: CartItem['iconKey'][] = [
    'diamond',
    'uc',
    'shield',
    'gamepad',
    'voucher',
    'crown',
    'sparkles',
    'mobile',
    'social',
    'app',
  ];
  const iconKey = validIconKeys.includes(obj.iconKey as CartItem['iconKey'])
    ? (obj.iconKey as CartItem['iconKey'])
    : 'gamepad';

  return {
    id,
    productId,
    productTitle,
    categoryLabel:
      typeof obj.categoryLabel === 'string' && obj.categoryLabel.trim()
        ? obj.categoryLabel.trim().slice(0, 60)
        : 'Top-Up',
    deliverySpeed:
      typeof obj.deliverySpeed === 'string' && obj.deliverySpeed.trim()
        ? obj.deliverySpeed.trim().slice(0, 60)
        : 'Instant',
    imageUrl:
      typeof obj.imageUrl === 'string' && obj.imageUrl.trim()
        ? obj.imageUrl.trim().slice(0, 500)
        : undefined,
    accentFrom:
      typeof obj.accentFrom === 'string' && obj.accentFrom.trim()
        ? obj.accentFrom.trim().slice(0, 24)
        : '#4f46e5',
    accentTo:
      typeof obj.accentTo === 'string' && obj.accentTo.trim()
        ? obj.accentTo.trim().slice(0, 24)
        : '#7c3aed',
    iconKey,
    packageId,
    packageLabel,
    unitPriceBdt: Math.max(1, Math.round(unitPriceBdt)),
    quantity: clampQuantity(Number(obj.quantity ?? 1)),
    playerUid,
    zoneId,
    customerName:
      typeof obj.customerName === 'string' && obj.customerName.trim()
        ? obj.customerName.trim().slice(0, 80)
        : undefined,
    orderDetails: cleanDetails,
    addedAtMs: Number.isFinite(Number(obj.addedAtMs)) ? Number(obj.addedAtMs) : Date.now(),
  };
}

export function sanitizeCartState(raw: unknown): CartState {
  if (!raw || typeof raw !== 'object') return createEmptyCartState();
  const obj = raw as Record<string, unknown>;
  const rawItems = Array.isArray(obj.items) ? obj.items : [];
  const deduped = new Map<string, CartItem>();

  for (const candidate of rawItems) {
    const clean = sanitizeCartItem(candidate);
    if (!clean) continue;
    if (!deduped.has(clean.id)) {
      deduped.set(clean.id, clean);
    }
    if (deduped.size >= MAX_CART_ITEMS) break;
  }

  return {
    items: Array.from(deduped.values()),
    couponCode: normalizeCouponCode(
      typeof obj.couponCode === 'string' ? obj.couponCode : ''
    ),
    updatedAtMs: Number.isFinite(Number(obj.updatedAtMs))
      ? Number(obj.updatedAtMs)
      : Date.now(),
  };
}

export function mergeCartStates(
  localState: CartState,
  remoteState: CartState | null
): CartState {
  if (!remoteState) return localState;

  const mergedMap = new Map<string, CartItem>();

  for (const item of remoteState.items) {
    mergedMap.set(item.id, item);
  }

  for (const localItem of localState.items) {
    const existing = mergedMap.get(localItem.id);
    if (existing) {
      mergedMap.set(localItem.id, {
        ...existing,
        quantity: clampQuantity(Math.max(existing.quantity, localItem.quantity)),
        addedAtMs: Math.max(existing.addedAtMs, localItem.addedAtMs),
      });
    } else if (mergedMap.size < MAX_CART_ITEMS) {
      mergedMap.set(localItem.id, localItem);
    }
  }

  const mergedItems = Array.from(mergedMap.values())
    .sort((a, b) => b.addedAtMs - a.addedAtMs)
    .slice(0, MAX_CART_ITEMS);

  return {
    items: mergedItems,
    couponCode: localState.couponCode || remoteState.couponCode || '',
    updatedAtMs: Math.max(localState.updatedAtMs, remoteState.updatedAtMs, Date.now()),
  };
}

export interface CouponValidationResult {
  valid: boolean;
  coupon: CouponDefinition | null;
  discountBdt: number;
  error?: string;
}

export function validateCouponForSubtotal(
  rawCode: string,
  subtotalBdt: number,
  coupons: CouponDefinition[] = DEFAULT_COUPONS
): CouponValidationResult {
  const code = normalizeCouponCode(rawCode);
  if (!code) {
    return {
      valid: false,
      coupon: null,
      discountBdt: 0,
      error: 'Enter a promo code to apply a discount.',
    };
  }

  const matched = coupons.find((c) => c.code.toUpperCase() === code);
  if (!matched) {
    return {
      valid: false,
      coupon: null,
      discountBdt: 0,
      error: `Promo code "${code}" is invalid or expired.`,
    };
  }

  if (subtotalBdt <= 0) {
    return {
      valid: false,
      coupon: null,
      discountBdt: 0,
      error: 'Add items to your cart before applying a promo code.',
    };
  }

  if (subtotalBdt < matched.minSubtotalBdt) {
    return {
      valid: false,
      coupon: null,
      discountBdt: 0,
      error: `Code ${matched.code} requires a minimum subtotal of ৳${matched.minSubtotalBdt.toLocaleString('en-US')}.`,
    };
  }

  let rawDiscount =
    matched.type === 'percent'
      ? Math.round((subtotalBdt * matched.value) / 100)
      : Math.round(matched.value);

  if (typeof matched.maxDiscountBdt === 'number') {
    rawDiscount = Math.min(rawDiscount, matched.maxDiscountBdt);
  }

  const safeDiscount = Math.max(0, Math.min(rawDiscount, Math.max(0, subtotalBdt - 1)));

  return {
    valid: true,
    coupon: matched,
    discountBdt: safeDiscount,
  };
}

export interface DynamicCartTotalsOptions {
  dynamicCoupons?: CouponRecord[];
  userUsages?: CouponUsageRecord[];
  userId?: string;
  nowMs?: number;
}

export function calculateCartTotals(
  items: CartItem[],
  couponCode: string,
  couponsOrOptions: CouponDefinition[] | DynamicCartTotalsOptions = DEFAULT_COUPONS
): CartTotals {
  let itemCount = 0;
  let subtotalBdt = 0;

  for (const item of items) {
    const qty = clampQuantity(item.quantity);
    itemCount += qty;
    subtotalBdt += Math.max(1, Math.round(item.unitPriceBdt)) * qty;
  }

  const cleanCode = normalizeCouponCode(couponCode);
  if (!cleanCode || items.length === 0) {
    return {
      itemCount,
      distinctCount: items.length,
      subtotalBdt,
      discountBdt: 0,
      totalBdt: subtotalBdt,
      appliedCoupon: null,
    };
  }

  if (!Array.isArray(couponsOrOptions)) {
    const dynamicCheck = validateDynamicCoupon({
      code: cleanCode,
      coupons: couponsOrOptions.dynamicCoupons ?? [],
      subtotalBdt,
      userUsages: couponsOrOptions.userUsages,
      userId: couponsOrOptions.userId,
      nowMs: couponsOrOptions.nowMs,
    });
    if (!dynamicCheck.valid || !dynamicCheck.coupon) {
      return {
        itemCount,
        distinctCount: items.length,
        subtotalBdt,
        discountBdt: 0,
        totalBdt: subtotalBdt,
        appliedCoupon: null,
        couponError: dynamicCheck.error,
      };
    }
    const maxAllowedTotalDiscount = Math.max(0, subtotalBdt - items.length);
    const discountBdt = Math.min(dynamicCheck.discountBdt, maxAllowedTotalDiscount);
    const totalBdt = Math.max(0, subtotalBdt - discountBdt);

    return {
      itemCount,
      distinctCount: items.length,
      subtotalBdt,
      discountBdt,
      totalBdt,
      appliedCoupon: dynamicCheck.coupon,
    };
  }

  const couponCheck = validateCouponForSubtotal(
    cleanCode,
    subtotalBdt,
    couponsOrOptions
  );
  if (!couponCheck.valid || !couponCheck.coupon) {
    return {
      itemCount,
      distinctCount: items.length,
      subtotalBdt,
      discountBdt: 0,
      totalBdt: subtotalBdt,
      appliedCoupon: null,
      couponError: couponCheck.error,
    };
  }

  // Ensure every item in multi-item checkout can receive at least ৳1 payable
  const maxAllowedTotalDiscount = Math.max(0, subtotalBdt - items.length);
  const discountBdt = Math.min(couponCheck.discountBdt, maxAllowedTotalDiscount);
  const totalBdt = Math.max(0, subtotalBdt - discountBdt);

  return {
    itemCount,
    distinctCount: items.length,
    subtotalBdt,
    discountBdt,
    totalBdt,
    appliedCoupon: couponCheck.coupon,
  };
}

export interface AllocatedItemAmount {
  item: CartItem;
  lineSubtotalBdt: number;
  discountBdt: number;
  finalAmountBdt: number;
}

/**
 * Splits a cart-wide discount across cart items proportionally so every resulting
 * Firestore `TopupOrder.amountBdt` is strictly >= 1 and exact sum matches `totalBdt`.
 */
export function allocateDiscountAcrossItems(
  items: CartItem[],
  totalDiscountBdt: number
): AllocatedItemAmount[] {
  if (items.length === 0) return [];
  const lines = items.map((item) => {
    const lineSubtotalBdt =
      Math.max(1, Math.round(item.unitPriceBdt)) * clampQuantity(item.quantity);
    return {
      item,
      lineSubtotalBdt,
      discountBdt: 0,
      finalAmountBdt: lineSubtotalBdt,
    };
  });

  const subtotal = lines.reduce((sum, l) => sum + l.lineSubtotalBdt, 0);
  const cappedDiscount = Math.max(
    0,
    Math.min(Math.round(totalDiscountBdt), Math.max(0, subtotal - lines.length))
  );

  if (cappedDiscount === 0) {
    return lines;
  }

  let allocatedSoFar = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const maxLineDiscount = Math.max(0, line.lineSubtotalBdt - 1);
    const share =
      i === lines.length - 1
        ? cappedDiscount - allocatedSoFar
        : Math.round((cappedDiscount * line.lineSubtotalBdt) / subtotal);
    const actualDiscount = Math.max(0, Math.min(share, maxLineDiscount));
    line.discountBdt = actualDiscount;
    line.finalAmountBdt = line.lineSubtotalBdt - actualDiscount;
    allocatedSoFar += actualDiscount;
  }

  // Distribute any remainder due to per-line rounding/flooring
  let remainder = cappedDiscount - allocatedSoFar;
  for (let i = 0; i < lines.length && remainder > 0; i += 1) {
    const headroom = lines[i].finalAmountBdt - 1;
    if (headroom > 0) {
      const add = Math.min(remainder, headroom);
      lines[i].discountBdt += add;
      lines[i].finalAmountBdt -= add;
      remainder -= add;
    }
  }

  return lines;
}

export const ENCRYPTED_DETAIL_PLACEHOLDER = '[ENCRYPTED]';
export const PURGED_DETAIL_PLACEHOLDER = '[PURGED]';
export const REDACTED_CART_PLACEHOLDER = '[Re-enter at checkout]';

const SENSITIVE_DETAIL_KEY_REGEX =
  /(password|passwd|secret|passcode|2fa|two[\s-]*factor|otp|recovery\s*code|backup\s*code|security\s*code|\bpin\b)/i;

export function isSensitiveOrderDetailKey(label: string): boolean {
  const clean = String(label ?? '').trim();
  if (!clean) return false;
  return SENSITIVE_DETAIL_KEY_REGEX.test(clean);
}

export function isPlaceholderDetailValue(value: string): boolean {
  const clean = String(value ?? '').trim();
  return (
    clean === ENCRYPTED_DETAIL_PLACEHOLDER ||
    clean === PURGED_DETAIL_PLACEHOLDER ||
    clean === REDACTED_CART_PLACEHOLDER
  );
}

export function hasSensitiveOrderDetails(
  orderDetails?: Record<string, string>
): boolean {
  if (!orderDetails || typeof orderDetails !== 'object') return false;
  for (const [key, rawVal] of Object.entries(orderDetails)) {
    if (!isSensitiveOrderDetailKey(key)) continue;
    const val = String(rawVal ?? '').trim();
    if (val && !isPlaceholderDetailValue(val)) {
      return true;
    }
  }
  return false;
}

export function redactOrderDetails(
  orderDetails?: Record<string, string>,
  placeholder: string = REDACTED_CART_PLACEHOLDER
): Record<string, string> | undefined {
  if (!orderDetails || typeof orderDetails !== 'object') return undefined;
  const out: Record<string, string> = {};
  for (const [rawKey, rawVal] of Object.entries(orderDetails).slice(0, 20)) {
    const key = String(rawKey ?? '').trim().slice(0, 40);
    if (!key) continue;
    const val = String(rawVal ?? '').slice(0, 300);
    if (isSensitiveOrderDetailKey(key) && val.trim() && !isPlaceholderDetailValue(val)) {
      out[key] = placeholder;
    } else {
      out[key] = val;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export function redactCartStateForPersistence(state: CartState): CartState {
  return {
    ...state,
    items: state.items.map((item) => {
      if (!item.orderDetails) return item;
      const redacted = redactOrderDetails(item.orderDetails, REDACTED_CART_PLACEHOLDER);
      return redacted ? { ...item, orderDetails: redacted } : { ...item, orderDetails: undefined };
    }),
  };
}

export function loadCartFromStorage(): CartState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createEmptyCartState();
  }
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return createEmptyCartState();
    return sanitizeCartState(JSON.parse(raw));
  } catch {
    return createEmptyCartState();
  }
}

export function saveCartToStorage(state: CartState): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    const safeState = redactCartStateForPersistence(state);
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(safeState));
  } catch {
    // Ignore storage quota or private mode failures
  }
}

export function clearCartFromStorage(): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.removeItem(CART_STORAGE_KEY);
  } catch {
    // Ignore storage unavailability
  }
}
