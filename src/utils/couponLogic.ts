import type {
  CouponDiscountType,
  CouponRecord,
  CouponUsageRecord,
} from '../types/store';

export interface DynamicCouponValidationResult {
  valid: boolean;
  coupon: CouponRecord | null;
  discountBdt: number;
  finalTotalBdt: number;
  error?: string;
}

export function normalizeCouponCodeInput(rawCode: string): string {
  return (rawCode || '').trim().toUpperCase().slice(0, 32);
}

export function isValidCouponCodeFormat(code: string): boolean {
  return /^[A-Z0-9_-]{2,32}$/.test(code);
}

export function parseCouponExpiryMs(expiryDate?: string): number | null {
  if (!expiryDate || typeof expiryDate !== 'string') return null;
  const trimmed = expiryDate.trim();
  if (!trimmed) return null;

  // Date-only picker values (YYYY-MM-DD) remain valid through end of that local day
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [yearStr, monthStr, dayStr] = trimmed.split('-');
    const year = Number(yearStr);
    const month = Number(monthStr);
    const day = Number(dayStr);
    if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
      return null;
    }
    const endOfDay = new Date(year, month - 1, day, 23, 59, 59, 999);
    return Number.isNaN(endOfDay.getTime()) ? null : endOfDay.getTime();
  }

  const parsed = Date.parse(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

export function isCouponExpired(
  expiryDate?: string,
  nowMs = Date.now()
): boolean {
  const expiryMs = parseCouponExpiryMs(expiryDate);
  if (expiryMs === null) return false;
  return nowMs > expiryMs;
}

export function computeCouponDiscount(
  coupon: Pick<CouponRecord, 'type' | 'value' | 'maxDiscount'>,
  subtotalBdt: number
): number {
  const safeSubtotal = Math.max(0, Math.round(Number(subtotalBdt) || 0));
  if (safeSubtotal <= 0) return 0;

  const safeValue = Math.max(0, Number(coupon.value) || 0);
  let rawDiscount =
    coupon.type === 'percent'
      ? Math.round((safeSubtotal * safeValue) / 100)
      : Math.round(safeValue);

  if (
    coupon.type === 'percent' &&
    typeof coupon.maxDiscount === 'number' &&
    coupon.maxDiscount > 0
  ) {
    rawDiscount = Math.min(rawDiscount, Math.round(coupon.maxDiscount));
  }

  // Cap discount to subtotal so order total is never negative
  return Math.max(0, Math.min(rawDiscount, safeSubtotal));
}

export function countUserCouponUses(
  usages: CouponUsageRecord[],
  couponIdOrCode: string,
  userId?: string
): number {
  const normalized = normalizeCouponCodeInput(couponIdOrCode);
  if (!normalized) return 0;
  return usages.filter((u) => {
    const matchesUser = userId ? u.userId === userId : true;
    const matchesCoupon =
      u.couponId.toUpperCase() === normalized ||
      u.couponCode.toUpperCase() === normalized;
    return matchesUser && matchesCoupon;
  }).length;
}

export function validateDynamicCoupon(params: {
  code: string;
  coupons: CouponRecord[];
  subtotalBdt: number;
  userUsages?: CouponUsageRecord[];
  userId?: string;
  userUsagesCount?: number;
  nowMs?: number;
}): DynamicCouponValidationResult {
  const cleanCode = normalizeCouponCodeInput(params.code);
  const safeSubtotal = Math.max(0, Math.round(Number(params.subtotalBdt) || 0));
  const nowMs = params.nowMs ?? Date.now();

  if (!cleanCode) {
    console.log('Coupon validation:', { code: '', valid: false, reason: 'empty' });
    return {
      valid: false,
      coupon: null,
      discountBdt: 0,
      finalTotalBdt: safeSubtotal,
      error: 'Enter a coupon code.',
    };
  }

  const matched = params.coupons.find(
    (c) => c.code.toUpperCase() === cleanCode || c.id.toUpperCase() === cleanCode
  );

  if (!matched) {
    console.log('Coupon validation:', {
      code: cleanCode,
      valid: false,
      reason: 'not_found',
    });
    return {
      valid: false,
      coupon: null,
      discountBdt: 0,
      finalTotalBdt: safeSubtotal,
      error: 'Invalid coupon',
    };
  }

  if (!matched.active) {
    console.log('Coupon validation:', {
      code: cleanCode,
      valid: false,
      reason: 'inactive',
    });
    return {
      valid: false,
      coupon: null,
      discountBdt: 0,
      finalTotalBdt: safeSubtotal,
      error: 'This coupon is currently inactive.',
    };
  }

  if (isCouponExpired(matched.expiryDate, nowMs)) {
    console.log('Coupon validation:', {
      code: cleanCode,
      valid: false,
      reason: 'expired',
    });
    return {
      valid: false,
      coupon: null,
      discountBdt: 0,
      finalTotalBdt: safeSubtotal,
      error: 'Coupon expired',
    };
  }

  if (
    typeof matched.usageLimit === 'number' &&
    matched.usageLimit > 0 &&
    matched.usedCount >= matched.usageLimit
  ) {
    console.log('Coupon validation:', {
      code: cleanCode,
      valid: false,
      reason: 'usage_limit_reached',
    });
    return {
      valid: false,
      coupon: null,
      discountBdt: 0,
      finalTotalBdt: safeSubtotal,
      error: 'Coupon usage limit reached.',
    };
  }

  if (safeSubtotal <= 0) {
    return {
      valid: false,
      coupon: null,
      discountBdt: 0,
      finalTotalBdt: 0,
      error: 'Add items to your cart before applying a coupon.',
    };
  }

  if (matched.minOrderAmount > 0 && safeSubtotal < matched.minOrderAmount) {
    console.log('Coupon validation:', {
      code: cleanCode,
      valid: false,
      reason: 'min_order_not_met',
      minOrderAmount: matched.minOrderAmount,
      subtotalBdt: safeSubtotal,
    });
    return {
      valid: false,
      coupon: null,
      discountBdt: 0,
      finalTotalBdt: safeSubtotal,
      error: `Minimum order ৳${matched.minOrderAmount.toLocaleString('en-US')} required`,
    };
  }

  const perUserLimit =
    typeof matched.perUserLimit === 'number' && matched.perUserLimit > 0
      ? matched.perUserLimit
      : 1;
  const userUses =
    typeof params.userUsagesCount === 'number'
      ? params.userUsagesCount
      : countUserCouponUses(params.userUsages ?? [], matched.id || matched.code, params.userId);

  if (userUses >= perUserLimit) {
    console.log('Coupon validation:', {
      code: cleanCode,
      valid: false,
      reason: 'per_user_limit_reached',
      userUses,
      perUserLimit,
    });
    return {
      valid: false,
      coupon: null,
      discountBdt: 0,
      finalTotalBdt: safeSubtotal,
      error: `You have already used this coupon (${userUses}/${perUserLimit} uses).`,
    };
  }

  const discountBdt = computeCouponDiscount(matched, safeSubtotal);
  const finalTotalBdt = Math.max(0, safeSubtotal - discountBdt);

  console.log('Coupon validation:', {
    code: matched.code,
    valid: true,
    discountBdt,
    finalTotalBdt,
  });
  console.log('Coupon applied:', matched.code, discountBdt);

  return {
    valid: true,
    coupon: matched,
    discountBdt,
    finalTotalBdt,
  };
}

export interface AdminCouponDraftInput {
  code: string;
  type: CouponDiscountType;
  value: number;
  minOrderAmount: number;
  maxDiscount?: number;
  expiryDate?: string;
  usageLimit?: number;
  perUserLimit: number;
  active: boolean;
}

export function validateAdminCouponDraft(
  draft: AdminCouponDraftInput,
  existingCoupons: CouponRecord[],
  editingCouponId?: string | null
): { valid: boolean; normalizedCode: string; error?: string } {
  const code = normalizeCouponCodeInput(draft.code);
  if (!code || !isValidCouponCodeFormat(code)) {
    return {
      valid: false,
      normalizedCode: code,
      error:
        'Coupon code must be 2–32 characters using uppercase letters, numbers, hyphens, or underscores.',
    };
  }

  const duplicate = existingCoupons.find(
    (c) =>
      c.code.toUpperCase() === code &&
      (!editingCouponId || c.id.toUpperCase() !== editingCouponId.toUpperCase())
  );
  if (duplicate) {
    return {
      valid: false,
      normalizedCode: code,
      error: `Coupon code "${code}" already exists.`,
    };
  }

  if (!Number.isFinite(draft.value) || draft.value <= 0) {
    return {
      valid: false,
      normalizedCode: code,
      error: 'Discount value must be greater than 0.',
    };
  }

  if (draft.type === 'percent' && draft.value > 100) {
    return {
      valid: false,
      normalizedCode: code,
      error: 'Percentage discount cannot exceed 100%.',
    };
  }

  if (draft.type === 'fixed' && draft.value > 50000) {
    return {
      valid: false,
      normalizedCode: code,
      error: 'Fixed discount cannot exceed ৳50,000.',
    };
  }

  if (!Number.isFinite(draft.minOrderAmount) || draft.minOrderAmount < 0) {
    return {
      valid: false,
      normalizedCode: code,
      error: 'Minimum order amount must be 0 or greater.',
    };
  }

  if (
    typeof draft.maxDiscount === 'number' &&
    (!Number.isFinite(draft.maxDiscount) || draft.maxDiscount < 0)
  ) {
    return {
      valid: false,
      normalizedCode: code,
      error: 'Maximum discount cap must be 0 or greater.',
    };
  }

  if (
    typeof draft.usageLimit === 'number' &&
    (!Number.isFinite(draft.usageLimit) || draft.usageLimit < 0)
  ) {
    return {
      valid: false,
      normalizedCode: code,
      error: 'Total usage limit must be 0 or greater.',
    };
  }

  if (!Number.isFinite(draft.perUserLimit) || draft.perUserLimit < 1) {
    return {
      valid: false,
      normalizedCode: code,
      error: 'Per-user limit must be at least 1.',
    };
  }

  return { valid: true, normalizedCode: code };
}

export function formatCouponValueSummary(coupon: Pick<CouponRecord, 'type' | 'value' | 'maxDiscount'>): string {
  if (coupon.type === 'percent') {
    return typeof coupon.maxDiscount === 'number' && coupon.maxDiscount > 0
      ? `${coupon.value}% (max ৳${coupon.maxDiscount.toLocaleString('en-US')})`
      : `${coupon.value}%`;
  }
  return `৳${coupon.value.toLocaleString('en-US')} Flat`;
}
