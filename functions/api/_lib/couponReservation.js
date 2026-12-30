import { computeServerCouponDiscount, sanitizeText } from './emonpayLogic.js';

function sanitizeIdPart(raw, maxLen) {
  return String(raw || '')
    .trim()
    .replace(/[^A-Za-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, maxLen);
}

/**
 * Deterministic coupon usage doc ID: {couponId}_{userId}_{orderId}
 * Strictly <= 128 chars and valid Firestore document ID characters.
 */
export function makeCouponUsageDocId(couponId, userId, orderId) {
  const c = sanitizeIdPart(couponId, 32).toUpperCase() || 'COUPON';
  const u = sanitizeIdPart(userId, 40) || 'USER';
  const o = sanitizeIdPart(orderId, 50) || 'ORDER';
  return `${c}_${u}_${o}`.slice(0, 128);
}

export function buildCouponUsageQuery(couponCode, userId) {
  return {
    from: [{ collectionId: 'couponUsages' }],
    where: {
      compositeFilter: {
        op: 'AND',
        filters: [
          {
            fieldFilter: {
              field: { fieldPath: 'couponCode' },
              op: 'EQUAL',
              value: { stringValue: String(couponCode).toUpperCase() },
            },
          },
          {
            fieldFilter: {
              field: { fieldPath: 'userId' },
              op: 'EQUAL',
              value: { stringValue: String(userId) },
            },
          },
        ],
      },
    },
    limit: 100,
  };
}

/**
 * Reserve a coupon usage atomically inside an open Firestore transaction.
 * Callers must commit the returned `writes` inside the same transaction `txId`.
 */
export async function reserveCouponInTransaction({
  fb,
  txId,
  couponCode,
  userId,
  orderId,
  orderNumber,
  subtotalBdt,
  usageStatus = 'reserved',
  nowMs = Date.now(),
}) {
  const normalizedCode = sanitizeText(couponCode, 32).toUpperCase();
  if (!normalizedCode) {
    return {
      valid: true,
      couponCode: '',
      discountBdt: 0,
      usageDocId: '',
      writes: [],
    };
  }

  const couponSnap = await fb.fsGetDoc('coupons', normalizedCode, txId);
  if (!couponSnap.exists) {
    return {
      valid: false,
      statusCode: 400,
      error: `Coupon "${normalizedCode}" was not found.`,
    };
  }

  const usages = await fb.fsRunQuery(
    buildCouponUsageQuery(normalizedCode, userId),
    txId
  );

  const couponEval = computeServerCouponDiscount({
    couponDoc: couponSnap.data,
    subtotalBdt,
    userRedemptionCount: usages.length,
    nowMs,
  });

  if (!couponEval.valid) {
    return {
      valid: false,
      statusCode: 400,
      error: couponEval.error,
    };
  }

  const usageDocId = makeCouponUsageDocId(normalizedCode, userId, orderId);
  const currentUsed = Math.max(0, Math.round(Number(couponSnap.data?.usedCount ?? 0)));

  const writes = [
    fb.makePatchWrite(
      'coupons',
      normalizedCode,
      { usedCount: currentUsed + 1 },
      ['updatedAt'],
      { exists: true }
    ),
    fb.makeSetWrite(
      'couponUsages',
      usageDocId,
      {
        couponId: normalizedCode,
        couponCode: normalizedCode,
        userId,
        orderId,
        orderNumber: sanitizeText(orderNumber || orderId, 32),
        discountBdt: couponEval.discountBdt,
        status: usageStatus,
      },
      usageStatus === 'confirmed' ? ['createdAt', 'paidAt', 'updatedAt'] : ['createdAt', 'updatedAt'],
      { exists: false }
    ),
  ];

  return {
    valid: true,
    couponCode: normalizedCode,
    discountBdt: couponEval.discountBdt,
    usageDocId,
    nextUsedCount: currentUsed + 1,
    writes,
  };
}

/**
 * Re-verify coupon reservation inside finalizeOrder's Firestore transaction.
 * Does NOT double-count usedCount for already-reserved orders or retries.
 */
export async function verifyAndConfirmCouponInTransaction({
  fb,
  txId,
  couponCode,
  userId,
  txnDocId,
  txnData,
  nowMs = Date.now(),
}) {
  const normalizedCode = sanitizeText(couponCode, 32).toUpperCase();
  if (!normalizedCode) {
    return { ok: true, writes: [] };
  }

  const couponSnap = await fb.fsGetDoc('coupons', normalizedCode, txId);
  if (!couponSnap.exists) {
    return {
      ok: false,
      reason: `Coupon "${normalizedCode}" no longer exists.`,
      flagReason: 'COUPON_NOT_FOUND',
    };
  }

  const couponData = couponSnap.data || {};
  const usageLimit = Math.max(0, Math.round(Number(couponData.usageLimit ?? 0)));
  const usedCount = Math.max(0, Math.round(Number(couponData.usedCount ?? 0)));
  const perUserLimit = Math.max(1, Math.round(Number(couponData.perUserLimit ?? 1)));

  const deterministicId = makeCouponUsageDocId(normalizedCode, userId, txnDocId);
  const storedUsageId = sanitizeText(txnData?.couponUsageId || '', 128);
  const legacyUsageId = `cu_${txnDocId}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);

  const primaryUsageId = storedUsageId || deterministicId;
  let usageSnap = await fb.fsGetDoc('couponUsages', primaryUsageId, txId);
  let resolvedUsageId = primaryUsageId;

  if (!usageSnap.exists && primaryUsageId !== deterministicId) {
    const detSnap = await fb.fsGetDoc('couponUsages', deterministicId, txId);
    if (detSnap.exists) {
      usageSnap = detSnap;
      resolvedUsageId = deterministicId;
    }
  }
  if (!usageSnap.exists && txnData?.couponReserved !== true) {
    const legacySnap = await fb.fsGetDoc('couponUsages', legacyUsageId, txId);
    if (legacySnap.exists) {
      usageSnap = legacySnap;
      resolvedUsageId = legacyUsageId;
    }
  }

  if (couponData.active === false) {
    return {
      ok: false,
      reason: `Coupon "${normalizedCode}" is disabled.`,
      flagReason: 'COUPON_DISABLED',
    };
  }

  if (couponData.expiryDate) {
    const expMs = Date.parse(couponData.expiryDate);
    if (Number.isFinite(expMs) && nowMs > expMs) {
      return {
        ok: false,
        reason: `Coupon "${normalizedCode}" has expired.`,
        flagReason: 'COUPON_EXPIRED',
      };
    }
  }

  // Case A: Usage was already reserved at order creation (expected path)
  if (usageSnap.exists) {
    const usage = usageSnap.data || {};
    if (usage.userId !== userId || usage.couponCode !== normalizedCode) {
      return {
        ok: false,
        reason: 'Coupon reservation does not match this order or user.',
        flagReason: 'COUPON_RESERVATION_MISMATCH',
      };
    }

    if (usageLimit > 0 && usedCount > usageLimit) {
      return {
        ok: false,
        reason: `Coupon "${normalizedCode}" usage limit exceeded (${usedCount}/${usageLimit}).`,
        flagReason: 'COUPON_USAGE_LIMIT_EXCEEDED',
      };
    }

    const userUsages = await fb.fsRunQuery(
      buildCouponUsageQuery(normalizedCode, userId),
      txId
    );
    if (userUsages.length > perUserLimit) {
      return {
        ok: false,
        reason: `Per-user limit exceeded for coupon "${normalizedCode}" (${userUsages.length}/${perUserLimit}).`,
        flagReason: 'COUPON_PER_USER_LIMIT_EXCEEDED',
      };
    }

    // Already confirmed (idempotent retry)
    if (usage.status === 'confirmed') {
      return { ok: true, writes: [] };
    }

    return {
      ok: true,
      writes: [
        fb.makePatchWrite(
          'couponUsages',
          resolvedUsageId,
          { status: 'confirmed' },
          ['paidAt', 'updatedAt'],
          { exists: true }
        ),
      ],
    };
  }

  // If checkout explicitly claimed it reserved a coupon but the usage doc is missing, fail closed!
  if (txnData?.couponReserved === true) {
    return {
      ok: false,
      reason: `Reserved coupon usage record for "${normalizedCode}" is missing.`,
      flagReason: 'COUPON_RESERVATION_MISSING',
    };
  }

  // Case B: Legacy pre-migration in-flight order without reservation
  const userUsages = await fb.fsRunQuery(
    buildCouponUsageQuery(normalizedCode, userId),
    txId
  );
  if (usageLimit > 0 && usedCount >= usageLimit) {
    return {
      ok: false,
      reason: `Coupon "${normalizedCode}" usage limit reached (${usedCount}/${usageLimit}).`,
      flagReason: 'COUPON_USAGE_LIMIT_EXCEEDED',
    };
  }
  if (userUsages.length >= perUserLimit) {
    return {
      ok: false,
      reason: `Per-user limit reached for coupon "${normalizedCode}" (${userUsages.length}/${perUserLimit}).`,
      flagReason: 'COUPON_PER_USER_LIMIT_EXCEEDED',
    };
  }

  const orderIds = Array.isArray(txnData?.orderIds) ? txnData.orderIds : [txnDocId];
  return {
    ok: true,
    writes: [
      fb.makePatchWrite(
        'coupons',
        normalizedCode,
        { usedCount: usedCount + 1 },
        ['updatedAt'],
        { exists: true }
      ),
      fb.makeSetWrite(
        'couponUsages',
        deterministicId,
        {
          couponId: normalizedCode,
          couponCode: normalizedCode,
          userId,
          orderId: orderIds[0] || txnDocId,
          orderNumber: sanitizeText(txnData?.orderNumber || txnDocId, 32),
          discountBdt: Math.max(0, Math.round(Number(txnData?.discountBdt ?? 0))),
          status: 'confirmed',
        },
        ['createdAt', 'paidAt', 'updatedAt'],
        { exists: false }
      ),
    ],
  };
}

/**
 * Build transaction writes to release a reserved (unconfirmed) coupon usage
 * when an EmonPay checkout fails or is cancelled.
 */
export async function buildReleaseReservedCouponWrites({
  fb,
  txId,
  couponCode,
  userId,
  txnDocId,
  couponUsageId,
}) {
  const normalizedCode = sanitizeText(couponCode, 32).toUpperCase();
  if (!normalizedCode) return [];

  const usageDocId =
    sanitizeText(couponUsageId || '', 128) ||
    makeCouponUsageDocId(normalizedCode, userId, txnDocId);

  const usageSnap = await fb.fsGetDoc('couponUsages', usageDocId, txId);
  if (!usageSnap.exists || usageSnap.data?.status !== 'reserved') {
    return [];
  }

  const writes = [fb.makeDeleteWrite('couponUsages', usageDocId, { exists: true })];
  const couponSnap = await fb.fsGetDoc('coupons', normalizedCode, txId);
  if (couponSnap.exists) {
    const currentUsed = Math.max(0, Math.round(Number(couponSnap.data?.usedCount ?? 0)));
    writes.push(
      fb.makePatchWrite(
        'coupons',
        normalizedCode,
        { usedCount: Math.max(0, currentUsed - 1) },
        ['updatedAt'],
        { exists: true }
      )
    );
  }
  return writes;
}
