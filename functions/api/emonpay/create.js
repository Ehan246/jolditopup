import { createFirebaseClients, verifyFirebaseIdToken } from '../_lib/firebase.js';
import {
  EMONPAY_BASE_URL,
  WALLET_BALANCE_CAP_BDT,
  validateDepositAmount,
  allocateDiscountAcrossLines,
  buildEmonPayCreatePayload,
  computeServerCouponDiscount,
  extractCreateTransactionId,
  generateDocId,
  generateOrderNumber,
  jsonResponse,
  maskCustomerName,
  resolveRealCustomerName,
  resolveServerPackageCatalog,
  sanitizeText,
  validateAndPriceCartItems,
} from '../_lib/emonpayLogic.js';
import { markEmonPayFailed } from '../_lib/fulfillment.js';

export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    const apiKey = String(env?.EMONPAY_API_KEY || '').trim();
    if (!apiKey) {
      return jsonResponse(
        { error: 'EmonPay API key is not configured on Cloudflare Pages.' },
        500
      );
    }

    const fb = createFirebaseClients(env);

    // 1. Authenticate caller via Firebase ID Token
    let authUser;
    try {
      authUser = await verifyFirebaseIdToken(
        request.headers.get('Authorization'),
        fb.config.projectId
      );
    } catch (authErr) {
      return jsonResponse(
        { error: authErr instanceof Error ? authErr.message : 'Unauthorized request.' },
        401
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
    }

    // 2. Load user profile (ban check), RTDB gateway config, general settings, and catalog
    const [userSnap, gatewayConfig, generalSettings, rtdbGames, firestoreCatalogDocs] =
      await Promise.all([
        fb.fsGetDoc('users', authUser.uid),
        fb.rtdbGet('settings/automatedGateways').catch(() => null),
        fb.rtdbGet('settings/general').catch(() => null),
        fb.rtdbGet('games').catch(() => null),
        fb.fsListCollection('catalogProducts', 100).catch(() => []),
      ]);

    if (userSnap.exists && userSnap.data?.isBanned === true) {
      return jsonResponse(
        { error: 'Your account has been suspended. Please contact support.' },
        403
      );
    }

    // Checkout and wallet deposit have separate switches (accept boolean true or string 'true')
    const isFlagEnabled = (raw) => raw === true || raw === 'true';
    if (body.type === 'deposit' && !isFlagEnabled(gatewayConfig?.emonpay?.enabled)) {
      return jsonResponse({ error: 'EmonPay wallet deposit is currently disabled.' }, 403);
    }
    if (body.type !== 'deposit' && !isFlagEnabled(gatewayConfig?.emonpayEnabled)) {
      return jsonResponse(
        { error: 'EmonPay automated checkout is currently disabled by administrator.' },
        403
      );
    }

    // 3. Validate billing details
    const billing = body.billing && typeof body.billing === 'object' ? body.billing : {};
    const cusName = sanitizeText(
      resolveRealCustomerName(billing.name, userSnap.data?.displayName, authUser.name),
      80
    );
    const cusEmail = sanitizeText(
      billing.email || userSnap.data?.email || authUser.email || '',
      120
    );
    const billingPhone = sanitizeText(billing.phone || userSnap.data?.phone || '', 20);
    const billingAddress = sanitizeText(
      billing.address || userSnap.data?.address || '',
      300
    );

    // Wallet deposit: no cart, amount validated server-side
    if (body.type === 'deposit') {
      return await createDeposit({
        fb, apiKey, request, authUser, userSnap, limits: gatewayConfig?.emonpay,
        rawAmount: body.amount, cusName, cusEmail,
      });
    }

    if (cusName.length < 2) {
      return jsonResponse({ error: 'Please enter a valid customer name.' }, 400);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cusEmail)) {
      return jsonResponse({ error: 'Please provide a valid email address for checkout.' }, 400);
    }

    // 4. Validate and price cart items authoritatively on server
    const catalogMap = resolveServerPackageCatalog(
      rtdbGames,
      firestoreCatalogDocs.map((d) => d.data)
    );
    const priced = validateAndPriceCartItems(body.items, catalogMap);
    if (!priced.valid) {
      return jsonResponse({ error: priced.error }, 400);
    }

    const minOrderBdt = Math.max(1, Number(generalSettings?.minOrderAmountBdt ?? 10));
    if (priced.subtotalBdt < minOrderBdt) {
      return jsonResponse(
        { error: `Minimum order amount is ৳${minOrderBdt}.` },
        400
      );
    }

    // 5. Validate optional coupon on server
    const couponCode = sanitizeText(body.couponCode, 32).toUpperCase();
    let discountBdt = 0;
    let appliedCouponCode = '';

    if (couponCode) {
      const couponSnap = await fb.fsGetDoc('coupons', couponCode);
      if (!couponSnap.exists) {
        return jsonResponse({ error: `Coupon "${couponCode}" was not found.` }, 400);
      }
      const usages = await fb.fsRunQuery({
        from: [{ collectionId: 'couponUsages' }],
        where: {
          compositeFilter: {
            op: 'AND',
            filters: [
              {
                fieldFilter: {
                  field: { fieldPath: 'couponCode' },
                  op: 'EQUAL',
                  value: { stringValue: couponCode },
                },
              },
              {
                fieldFilter: {
                  field: { fieldPath: 'userId' },
                  op: 'EQUAL',
                  value: { stringValue: authUser.uid },
                },
              },
            ],
          },
        },
        limit: 100,
      });

      const couponEval = computeServerCouponDiscount({
        couponDoc: couponSnap.data,
        subtotalBdt: priced.subtotalBdt,
        userRedemptionCount: usages.length,
      });
      if (!couponEval.valid) {
        return jsonResponse({ error: couponEval.error }, 400);
      }
      discountBdt = couponEval.discountBdt;
      appliedCouponCode = couponEval.couponCode;
    }

    const linesWithDiscounts = allocateDiscountAcrossLines(priced.pricedLines, discountBdt);
    const totalPayableBdt = linesWithDiscounts.reduce((sum, l) => sum + l.finalAmountBdt, 0);

    if (!Number.isFinite(totalPayableBdt) || totalPayableBdt < 1) {
      return jsonResponse(
        {
          error:
            'Payable total after discount is ৳0. Complete ৳0 orders using another available method.',
        },
        400
      );
    }

    // 6. Persist Pending orders + recentFeed + paymentTransactions BEFORE calling EmonPay
    const orderNumber = generateOrderNumber();
    const orderIds = [];
    const writes = [];
    const customerAlias = maskCustomerName(cusName);

    linesWithDiscounts.forEach((line, index) => {
      const orderId = generateDocId('ord');
      orderIds.push(orderId);
      const lineOrderNumber =
        linesWithDiscounts.length > 1 ? `${orderNumber}-${index + 1}` : orderNumber;
      const packageLabel =
        line.quantity > 1 ? `${line.packageLabel} ×${line.quantity}` : line.packageLabel;

      const orderDoc = {
        orderNumber: lineOrderNumber.slice(0, 32),
        userId: authUser.uid,
        userEmail: cusEmail,
        customerName: cusName,
        productId: line.productId,
        productTitle: line.productTitle,
        packageId: line.packageId,
        packageLabel: sanitizeText(packageLabel, 100),
        amountBdt: line.finalAmountBdt,
        playerUid: line.playerUid,
        zoneId: line.zoneId,
        ...(line.orderDetails ? { orderDetails: line.orderDetails } : {}),
        ...(appliedCouponCode && line.discountBdt > 0
          ? { couponCode: appliedCouponCode, discountBdt: line.discountBdt }
          : {}),
        billingEmail: cusEmail,
        ...(billingPhone ? { billingPhone } : {}),
        ...(billingAddress ? { billingAddress } : {}),
        paymentMethod: 'emonpay',
        senderNumber: 'EmonPay Auto',
        trxId: 'PENDING',
        paymentTxnId: '',
        status: 'Pending',
      };

      writes.push(fb.makeSetWrite('orders', orderId, orderDoc, ['createdAt', 'updatedAt']));
      writes.push(
        fb.makeSetWrite(
          'recentFeed',
          `feed_${orderId}`,
          {
            userId: authUser.uid,
            orderId,
            orderNumber: lineOrderNumber.slice(0, 32),
            customerAlias,
            productTitle: line.productTitle,
            packageLabel: sanitizeText(packageLabel, 100),
            amountBdt: line.finalAmountBdt,
            status: 'Pending',
          },
          ['createdAt', 'updatedAt']
        )
      );
    });

    const primaryOrderId = orderIds[0];
    writes.push(
      fb.makeSetWrite(
        'paymentTransactions',
        primaryOrderId,
        {
          orderId: primaryOrderId,
          orderNumber,
          orderIds,
          userId: authUser.uid,
          customerName: cusName,
          customerEmail: cusEmail,
          gateway: 'emonpay',
          amount: totalPayableBdt,
          subtotalBdt: priced.subtotalBdt,
          discountBdt,
          couponCode: appliedCouponCode,
          currency: 'BDT',
          txnId: '',
          status: 'Pending',
          processed: false,
        },
        ['createdAt', 'updatedAt']
      )
    );

    await fb.fsCommit(writes);

    // 7. Call EmonPay Create API
    const reqUrl = new URL(request.url);
    const emonPayload = buildEmonPayCreatePayload({
      cusName,
      cusEmail,
      amount: totalPayableBdt,
      orderId: primaryOrderId,
      origin: reqUrl.origin,
    });

    const mpRes = await fetch(`${EMONPAY_BASE_URL}/api/payment/create`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'API-KEY': apiKey,
      },
      body: JSON.stringify(emonPayload),
    });

    const mpBody = await mpRes.json().catch(() => ({}));
    const paymentUrl = String(
      mpBody?.payment_url || mpBody?.data?.payment_url || ''
    ).trim();
    const createTxnId = extractCreateTransactionId(mpBody);

    console.log('[emonpay/create] fields:', Object.keys(mpBody?.data || mpBody || {}).join(','), {
      type: 'order',
      orderId: primaryOrderId,
      httpStatus: mpRes.status,
      amount: totalPayableBdt,
      metadataSent: Boolean(emonPayload.metadata?.order_id),
      hasTxnId: Boolean(createTxnId),
    });

    if (!mpRes.ok || !paymentUrl.startsWith('https://')) {
      await markEmonPayFailed({
        fb,
        txnDocId: primaryOrderId,
        reason: mpBody?.message || mpBody?.error || `EmonPay create returned ${mpRes.status}`,
      });
      return jsonResponse(
        {
          error:
            mpBody?.message ||
            mpBody?.error ||
            'Unable to initialize EmonPay checkout session. Please try again.',
        },
        502
      );
    }

    if (createTxnId) {
      try {
        await fb.fsCommit([
          fb.makePatchWrite(
            'paymentTransactions',
            primaryOrderId,
            { txnId: createTxnId, gatewayTxnId: createTxnId },
            ['updatedAt']
          ),
        ]);
      } catch (saveErr) {
        console.warn('[emonpay/create] failed to persist create-time txnId:', {
          orderId: primaryOrderId,
          error: saveErr instanceof Error ? saveErr.message : String(saveErr),
        });
      }
    }

    return jsonResponse({
      ok: true,
      orderId: primaryOrderId,
      orderIds,
      orderNumber,
      amount: totalPayableBdt,
      payment_url: paymentUrl,
    });
  } catch (err) {
    console.error('EmonPay create error:', err);
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Internal server error creating payment.' },
      500
    );
  }
}

async function createDeposit({
  fb, apiKey, request, authUser, userSnap, limits, rawAmount, cusName, cusEmail,
}) {
  if (!userSnap.exists) {
    return jsonResponse({ error: 'User profile not found. Please sign in again.' }, 400);
  }
  const check = validateDepositAmount(rawAmount, limits);
  if (!check.valid) return jsonResponse({ error: check.error }, 400);
  if (Number(userSnap.data?.walletBalance ?? 0) + check.amount > WALLET_BALANCE_CAP_BDT) {
    return jsonResponse({ error: 'This deposit would exceed the maximum wallet balance.' }, 400);
  }

  const depositId = generateDocId('dep');
  await fb.fsCommit([
    fb.makeSetWrite(
      'paymentTransactions',
      depositId,
      {
        type: 'deposit',
        orderId: depositId,
        orderNumber: generateOrderNumber(),
        orderIds: [],
        userId: authUser.uid,
        customerName: cusName,
        customerEmail: cusEmail,
        gateway: 'emonpay',
        amount: check.amount,
        currency: 'BDT',
        txnId: '',
        status: 'Pending',
        processed: false,
      },
      ['createdAt', 'updatedAt'],
      { exists: false }
    ),
  ]);

  const createPayload = buildEmonPayCreatePayload({
    cusName,
    cusEmail,
    amount: check.amount,
    orderId: depositId,
    origin: new URL(request.url).origin,
    type: 'deposit',
  });

  const mpRes = await fetch(`${EMONPAY_BASE_URL}/api/payment/create`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'API-KEY': apiKey },
    body: JSON.stringify(createPayload),
  });
  const mpBody = await mpRes.json().catch(() => ({}));
  const paymentUrl = String(mpBody?.payment_url || mpBody?.data?.payment_url || '').trim();
  const createTxnId = extractCreateTransactionId(mpBody);

  console.log('[emonpay/create] fields:', Object.keys(mpBody?.data || mpBody || {}).join(','), {
    type: 'deposit',
    orderId: depositId,
    httpStatus: mpRes.status,
    amount: check.amount,
    metadataSent: Boolean(createPayload.metadata?.order_id),
    hasTxnId: Boolean(createTxnId),
  });

  if (!mpRes.ok || !paymentUrl.startsWith('https://')) {
    const reason = mpBody?.message || mpBody?.error || 'Unable to start EmonPay checkout.';
    await markEmonPayFailed({ fb, txnDocId: depositId, reason });
    return jsonResponse({ error: reason }, 502);
  }

  if (createTxnId) {
    try {
      await fb.fsCommit([
        fb.makePatchWrite(
          'paymentTransactions',
          depositId,
          { txnId: createTxnId, gatewayTxnId: createTxnId },
          ['updatedAt']
        ),
      ]);
    } catch (saveErr) {
      console.warn('[emonpay/create] failed to persist deposit create-time txnId:', {
        orderId: depositId,
        error: saveErr instanceof Error ? saveErr.message : String(saveErr),
      });
    }
  }

  return jsonResponse({
    ok: true,
    type: 'deposit',
    orderId: depositId,
    amount: check.amount,
    payment_url: paymentUrl,
  });
}
