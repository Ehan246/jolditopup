import { createFirebaseClients, verifyFirebaseIdToken } from '../_lib/firebase.js';
import {
  EMONPAY_BASE_URL,
  WALLET_BALANCE_CAP_BDT,
  validateDepositAmount,
  allocateDiscountAcrossLines,
  buildEmonPayCreatePayload,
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
import { reserveCouponInTransaction } from '../_lib/couponReservation.js';
import { markEmonPayFailed } from '../_lib/fulfillment.js';
import {
  REDACTED_CART_PLACEHOLDER,
  encryptSensitiveOrderDetails,
  hasSensitiveOrderDetails,
} from '../_lib/orderCrypto.js';
import { maintenanceError } from '../_lib/orderGuards.js';
import { expireInBackground } from '../_lib/expirePayments.js';

async function safeMarkEmonPayFailed({ fb, txnDocId, reason }) {
  try {
    await markEmonPayFailed({ fb, txnDocId, reason });
  } catch (cleanupErr) {
    console.error('[emonpay/create] failed to mark transaction Failed:', {
      txnDocId,
      error: cleanupErr instanceof Error ? cleanupErr.message : String(cleanupErr),
    });
  }
}

async function callEmonPayCreateApi({ apiKey, payload, fb, txnDocId, type, amount }) {
  let mpRes;
  let mpBody = {};
  try {
    mpRes = await fetch(`${EMONPAY_BASE_URL}/api/payment/create`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'API-KEY': apiKey,
      },
      body: JSON.stringify(payload),
    });
    mpBody = await mpRes.json().catch(() => ({}));
  } catch (networkErr) {
    const reason =
      networkErr instanceof Error && networkErr.message
        ? `Network error contacting EmonPay: ${networkErr.message}`.slice(0, 240)
        : 'Network error contacting EmonPay.';
    console.error('[emonpay/create] network error:', {
      type,
      orderId: txnDocId,
      amount,
      error: networkErr instanceof Error ? networkErr.message : String(networkErr),
    });
    await safeMarkEmonPayFailed({ fb, txnDocId, reason });
    return {
      ok: false,
      response: jsonResponse(
        { error: 'Unable to reach payment gateway right now. Please try again.' },
        502
      ),
    };
  }

  const paymentUrl = String(mpBody?.payment_url || mpBody?.data?.payment_url || '').trim();
  const createTxnId = extractCreateTransactionId(mpBody);

  console.log('[emonpay/create] fields:', Object.keys(mpBody?.data || mpBody || {}).join(','), {
    type,
    orderId: txnDocId,
    httpStatus: mpRes.status,
    amount,
    metadataSent: Boolean(payload.metadata?.order_id),
    hasTxnId: Boolean(createTxnId),
  });

  if (!mpRes.ok || !paymentUrl.startsWith('https://')) {
    const reason =
      mpBody?.message ||
      mpBody?.error ||
      `EmonPay create returned ${mpRes.status}`;
    await safeMarkEmonPayFailed({ fb, txnDocId, reason });
    return {
      ok: false,
      response: jsonResponse(
        {
          error:
            mpBody?.message ||
            mpBody?.error ||
            'Unable to initialize EmonPay checkout session. Please try again.',
        },
        502
      ),
    };
  }

  return { ok: true, paymentUrl, createTxnId };
}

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

    const closed = await maintenanceError(fb, authUser);
    if (closed) return jsonResponse({ error: closed }, 503);

    expireInBackground(context, fb);

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
    }

    // 2. Load user profile (ban check), RTDB gateway config, general settings, and catalog
    const [userSnap, gatewayConfig, generalSettings, rtdbGames] =
      await Promise.all([
        fb.fsGetDoc('users', authUser.uid),
        fb.rtdbGet('settings/automatedGateways').catch((err) => {
        console.error('[create] read settings/automatedGateways failed:', err.message);
        return null;
      }),
        fb.rtdbGet('settings/general').catch((err) => {
        console.error('[create] read settings/general failed:', err.message);
        return null;
      }),
        fb.rtdbGet('games').catch((err) => {
        console.error('[create] read games failed:', err.message);
        return null;
      }),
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
    const catalogMap = resolveServerPackageCatalog(rtdbGames);
    if (Object.keys(catalogMap).length === 0) {
      return jsonResponse(
        { error: 'Prices are temporarily unavailable. Please try again shortly.' },
        503
      );
    }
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

    // 5. Encrypt any sensitive account fields (fail closed if key missing) before opening transaction
    const couponCode = sanitizeText(body.couponCode, 32).toUpperCase();
    const base64EncryptionKey = String(env?.ORDER_FIELD_ENCRYPTION_KEY || '').trim();
    const preparedLineDetails = [];
    for (const line of priced.pricedLines) {
      if (line.orderDetails && typeof line.orderDetails === 'object') {
        const hasRedacted = Object.values(line.orderDetails).some(
          (val) => String(val ?? '').trim() === REDACTED_CART_PLACEHOLDER
        );
        if (hasRedacted) {
          return jsonResponse(
            {
              error:
                'One or more account password fields need to be re-entered before completing checkout.',
            },
            400
          );
        }
        if (hasSensitiveOrderDetails(line.orderDetails)) {
          if (!base64EncryptionKey) {
            return jsonResponse(
              {
                error:
                  'Server encryption key is not configured. Please contact support before submitting account password fields.',
              },
              503
            );
          }
          try {
            const encrypted = await encryptSensitiveOrderDetails({
              orderDetails: line.orderDetails,
              base64Key: base64EncryptionKey,
            });
            if (encrypted.encryptedPayload && encrypted.encryptedPayload.length > 7800) {
              return jsonResponse(
                { error: 'Submitted credential details exceed the maximum supported size.' },
                400
              );
            }
            preparedLineDetails.push({
              orderDetails: encrypted.maskedDetails,
              orderDetailsEncrypted: encrypted.encryptedPayload,
            });
          } catch (encErr) {
            console.error('[emonpay/create] encryption error:', {
              message: encErr instanceof Error ? encErr.message : String(encErr),
            });
            return jsonResponse(
              { error: 'Unable to securely encrypt submitted account credentials.' },
              503
            );
          }
          continue;
        }
      }
      preparedLineDetails.push({
        orderDetails: line.orderDetails || null,
        orderDetailsEncrypted: null,
      });
    }

    // 6. Atomically reserve optional coupon + persist Pending orders + recentFeed + paymentTransactions
    const orderNumber = generateOrderNumber();
    const orderIds = priced.pricedLines.map(() => generateDocId('ord'));
    const primaryOrderId = orderIds[0];
    const customerAlias = maskCustomerName(cusName);
    let totalPayableBdt = 0;

    let committed = false;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const txId = await fb.fsBeginTransaction();
      try {
        const reservation = await reserveCouponInTransaction({
          fb,
          txId,
          couponCode,
          userId: authUser.uid,
          orderId: primaryOrderId,
          orderNumber,
          subtotalBdt: priced.subtotalBdt,
          usageStatus: 'reserved',
        });

        if (!reservation.valid) {
          await fb.fsRollback(txId);
          return jsonResponse(
            { error: reservation.error || 'Coupon is no longer valid.' },
            reservation.statusCode || 400
          );
        }

        const discountBdt = reservation.discountBdt;
        const appliedCouponCode = reservation.couponCode;
        const linesWithDiscounts = allocateDiscountAcrossLines(priced.pricedLines, discountBdt);
        totalPayableBdt = linesWithDiscounts.reduce((sum, l) => sum + l.finalAmountBdt, 0);

        if (!Number.isFinite(totalPayableBdt) || totalPayableBdt < 1) {
          await fb.fsRollback(txId);
          return jsonResponse(
            {
              error:
                'Payable total after discount is ৳0. Complete ৳0 orders using another available method.',
            },
            400
          );
        }

        const writes = [];
        if (reservation.writes.length > 0) {
          writes.push(...reservation.writes);
        }

        linesWithDiscounts.forEach((line, index) => {
          const orderId = orderIds[index];
          const lineOrderNumber =
            linesWithDiscounts.length > 1 ? `${orderNumber}-${index + 1}` : orderNumber;
          const packageLabel =
            line.quantity > 1 ? `${line.packageLabel} ×${line.quantity}` : line.packageLabel;
          const secured = preparedLineDetails[index] || {
            orderDetails: null,
            orderDetailsEncrypted: null,
          };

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
            ...(secured.orderDetails ? { orderDetails: secured.orderDetails } : {}),
            ...(secured.orderDetailsEncrypted
              ? { orderDetailsEncrypted: secured.orderDetailsEncrypted }
              : {}),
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

          writes.push(
            fb.makeSetWrite('orders', orderId, orderDoc, ['createdAt', 'updatedAt'], {
              exists: false,
            })
          );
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
              ['createdAt', 'updatedAt'],
              { exists: false }
            )
          );
        });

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
              couponReserved: Boolean(appliedCouponCode),
              couponUsageId: reservation.usageDocId || '',
              currency: 'BDT',
              txnId: '',
              status: 'Pending',
              processed: false,
            },
            ['createdAt', 'updatedAt'],
            { exists: false }
          )
        );

        await fb.fsCommit(writes, txId);
        committed = true;
        break;
      } catch (txErr) {
        await fb.fsRollback(txId);
        if (
          (txErr.code === 'ABORTED' || txErr.code === 'ALREADY_EXISTS' || txErr.status === 409) &&
          attempt < 2
        ) {
          continue;
        }
        throw txErr;
      }
    }

    if (!committed) {
      return jsonResponse(
        { error: 'Unable to initialize order due to high concurrency. Please try again.' },
        503
      );
    }

    // 7. Call EmonPay Create API
    const reqUrl = new URL(request.url);
    const emonPayload = buildEmonPayCreatePayload({
      cusName,
      cusEmail,
      amount: totalPayableBdt,
      orderId: primaryOrderId,
      origin: reqUrl.origin,
    });

    const createRes = await callEmonPayCreateApi({
      apiKey,
      payload: emonPayload,
      fb,
      txnDocId: primaryOrderId,
      type: 'order',
      amount: totalPayableBdt,
    });
    if (!createRes.ok) {
      return (
        createRes.response ||
        jsonResponse(
          { error: 'Unable to initialize EmonPay checkout session. Please try again.' },
          502
        )
      );
    }
    const { paymentUrl, createTxnId } = createRes;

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

  const createRes = await callEmonPayCreateApi({
    apiKey,
    payload: createPayload,
    fb,
    txnDocId: depositId,
    type: 'deposit',
    amount: check.amount,
  });
  if (!createRes.ok) {
    return (
      createRes.response ||
      jsonResponse(
        { error: 'Unable to start EmonPay checkout.' },
        502
      )
    );
  }
  const { paymentUrl, createTxnId } = createRes;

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
