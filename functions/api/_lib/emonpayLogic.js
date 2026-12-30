// Pure, Workers-compatible logic for EmonPay checkout, pricing, coupon validation, and webhook verification.

export const EMONPAY_BASE_URL = 'https://pay.emonpay.xyz';

// Fallback package prices aligned with src/data/catalog.ts in case RTDB/Firestore catalog has not been seeded yet.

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
 * RTDB `games` (written by the admin panel) is the only source of prices.
 * Anything missing there cannot be ordered.
 */
export function resolveServerPackageCatalog(rtdbGames) {
  const catalog = {};
  if (!rtdbGames || typeof rtdbGames !== 'object') return catalog;
  const entries = Array.isArray(rtdbGames)
    ? rtdbGames.filter(Boolean).map((g) => [g.id, g])
    : Object.entries(rtdbGames);
  for (const [key, rawGame] of entries) {
    if (!rawGame || typeof rawGame !== 'object') continue;
    const id = sanitizeText(rawGame.id || key, 64);
    const packages = normalizePackagesCollection(rawGame.packages);
    if (!id || Object.keys(packages).length === 0) continue;
    catalog[id] = {
      id,
      title: sanitizeText(rawGame.title || id, 100),
      categoryLabel: sanitizeText(rawGame.categoryLabel || 'Top-Up', 60),
      isActive: rawGame.isActive !== false,
      packages,
    };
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
