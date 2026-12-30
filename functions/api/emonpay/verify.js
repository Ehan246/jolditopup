import { createFirebaseClients, verifyFirebaseIdToken } from '../_lib/firebase.js';
import {
  extractVerifyFields,
  jsonResponse,
  sanitizeText,
  summarizeVerifyPayload,
  validateEmonPayVerifyResult,
} from '../_lib/emonpayLogic.js';
import {
  finalizeEmonPayTransaction,
  markEmonPayFailed,
  resolvePaymentTransactionDoc,
  verifyWithEmonPayApi,
} from '../_lib/fulfillment.js';
import { expireInBackground } from '../_lib/expirePayments.js';

async function handleVerifyRequest(request, env, params = {}) {
  const apiKey = String(env?.EMONPAY_API_KEY || '').trim();
  if (!apiKey) {
    return jsonResponse(
      { verified: false, error: 'EmonPay API key is not configured on Cloudflare Pages.' },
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
      { verified: false, error: authErr instanceof Error ? authErr.message : 'Unauthorized.' },
      401
    );
  }

  const orderId = sanitizeText(params.orderId, 128);
  const providedTxnId = sanitizeText(params.transactionId, 120);

  if (!orderId && !providedTxnId) {
    return jsonResponse(
      { verified: false, error: 'Missing orderId or transactionId parameter.' },
      400
    );
  }

  // 2. Load order/transaction record and enforce ownership or admin role
  const txnDoc = await resolvePaymentTransactionDoc({
    fb,
    orderId,
    transactionId: providedTxnId,
  });

  if (!txnDoc.exists) {
    return jsonResponse(
      { verified: false, error: 'Payment transaction record was not found.' },
      404
    );
  }

  const ownerUid = txnDoc.data?.userId || '';
  if (ownerUid !== authUser.uid) {
    const admin = await fb.isUserAdmin(authUser.uid, authUser.email, authUser.emailVerified);
    if (!admin) {
      return jsonResponse(
        { verified: false, error: 'You do not have permission to verify this order.' },
        403
      );
    }
  }

  // 3. Return idempotently if already verified and processed
  const effectiveTxnId = providedTxnId || sanitizeText(txnDoc.data?.txnId, 120);
  if (txnDoc.data?.processed === true) {
    const linkedIds =
      Array.isArray(txnDoc.data?.orderIds) && txnDoc.data.orderIds.length > 0
        ? txnDoc.data.orderIds
        : [txnDoc.id];
    const orderDocs = await Promise.all(linkedIds.map((oid) => fb.fsGetDoc('orders', oid)));
    return jsonResponse({
      verified: true,
      alreadyProcessed: true,
      type: txnDoc.data?.type || 'order',
      orderId: txnDoc.id,
      orderNumber: txnDoc.data?.orderNumber || txnDoc.id,
      transactionId: txnDoc.data?.txnId || effectiveTxnId,
      paidAmount: Number(txnDoc.data?.paidAmount ?? txnDoc.data?.amount ?? 0),
      status: txnDoc.data?.status || 'Processing',
      orders: orderDocs.filter((d) => d.exists).map((d) => ({ id: d.id, ...d.data })),
    });
  }

  if (!effectiveTxnId) {
    return jsonResponse(
      {
        verified: false,
        error: 'Transaction ID is not yet available for verification.',
        status: txnDoc.data?.status || 'Pending',
      },
      400
    );
  }

  // 4. Call EmonPay Verify API (never trust client query params)
  const verifyCall = await verifyWithEmonPayApi({
    apiKey,
    transactionId: effectiveTxnId,
  });

  if (!verifyCall.ok) {
    return jsonResponse(
      {
        verified: false,
        error:
          verifyCall.raw?.message ||
          verifyCall.raw?.error ||
          `EmonPay verification failed (HTTP ${verifyCall.statusCode}).`,
      },
      502
    );
  }

  // 5. Enforce status === 'COMPLETED', amount match, and orderId match (or safe fallback if gateway omits order ref)
  const expectedAmount = Number(txnDoc.data?.amount ?? 0);
  const storedTxnId = sanitizeText(txnDoc.data?.txnId, 120);
  const payloadSummary = summarizeVerifyPayload(verifyCall.raw);
  const validation = validateEmonPayVerifyResult(verifyCall.raw, {
    expectedAmount,
    expectedOrderId: txnDoc.id,
    expectedTransactionId: storedTxnId,
    allowMissingOrderIdFallback: true,
  });

  console.log('[emonpay/verify] validation:', {
    orderId: txnDoc.id,
    type: txnDoc.data?.type || 'order',
    status: payloadSummary.status,
    amount: payloadSummary.amount,
    expectedAmount,
    orderIdSource: payloadSummary.orderIdSource,
    hasStoredTxnId: Boolean(storedTxnId),
    metadataType: payloadSummary.metadataType,
    metadataFields: payloadSummary.metadataFields,
    ok: validation.ok,
    reason: validation.ok ? 'OK' : validation.reason,
    usedOrderIdFallback: Boolean(validation.usedOrderIdFallback),
  });

  if (validation.ok && validation.usedOrderIdFallback) {
    console.warn('[emonpay/verify] WARNING: order reference absent from EmonPay verify response; matched via status=COMPLETED, amount, and stored create-time transaction_id.', {
      orderId: txnDoc.id,
      type: txnDoc.data?.type || 'order',
      amount: validation.paidAmount,
    });
  }

  if (!validation.ok) {
    const gwStatus = extractVerifyFields(verifyCall.raw).status;
    if (['FAILED', 'CANCELLED', 'CANCELED', 'EXPIRED'].includes(gwStatus)) {
      await markEmonPayFailed({
        fb,
        txnDocId: txnDoc.id,
        transactionId: effectiveTxnId,
        reason: validation.error,
      });
    }
    return jsonResponse(
      {
        verified: false,
        status: gwStatus || 'FAILED',
        reason: validation.reason,
        error: validation.error,
      },
      400
    );
  }

  // 6. Atomically confirm order, store txn details, and trigger TopUp fulfillment
  const result = await finalizeEmonPayTransaction({
    fb,
    env,
    txnDocId: txnDoc.id,
    verifyResult: {
      ...validation,
      transactionId: validation.transactionId || effectiveTxnId,
    },
    source: 'verify',
  });

  const orderDocs = await Promise.all(result.orderIds.map((oid) => fb.fsGetDoc('orders', oid)));

  return jsonResponse({
    verified: true,
    type: result.type || 'order',
    alreadyProcessed: result.alreadyProcessed,
    orderId: result.orderId,
    orderNumber: txnDoc.data?.orderNumber || result.orderId,
    transactionId: result.transactionId,
    paidAmount: result.paidAmount,
    status: result.orderStatus,
    orders: orderDocs.filter((d) => d.exists).map((d) => ({ id: d.id, ...d.data })),
  });
}

export async function onRequestPost(context) {
  try {
    expireInBackground(context, createFirebaseClients(context.env));
    const body = await context.request.json().catch(() => ({}));
    return await handleVerifyRequest(context.request, context.env, {
      orderId: body?.orderId,
      transactionId:
        body?.transactionId ??
        body?.transaction_id ??
        body?.trx_id ??
        body?.trxId ??
        body?.payment_id ??
        '',
    });
  } catch (err) {
    console.error('EmonPay verify error:', err);
    return jsonResponse(
      {
        verified: false,
        error: err instanceof Error ? err.message : 'Internal payment verification error.',
      },
      err?.statusCode || 500
    );
  }
}

export async function onRequestGet(context) {
  try {
    const url = new URL(context.request.url);
    return await handleVerifyRequest(context.request, context.env, {
      orderId: url.searchParams.get('orderId') || '',
      transactionId:
        url.searchParams.get('transactionId') ||
        url.searchParams.get('transaction_id') ||
        url.searchParams.get('trx_id') ||
        '',
    });
  } catch (err) {
    console.error('EmonPay GET verify error:', err);
    return jsonResponse(
      {
        verified: false,
        error: err instanceof Error ? err.message : 'Internal payment verification error.',
      },
      err?.statusCode || 500
    );
  }
}
