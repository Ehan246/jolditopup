import { createFirebaseClients } from '../_lib/firebase.js';
import {
  extractVerifyFields,
  extractWebhookOrderId,
  extractWebhookTransactionId,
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

export const onRequestPost = handleWebhook;
export const onRequestGet = handleWebhook;

async function handleWebhook(context) {
  const { request, env } = context;

  try {
    const apiKey = String(env?.EMONPAY_API_KEY || '').trim();
    if (!apiKey) {
      return jsonResponse({ error: 'EMONPAY_API_KEY is not configured.' }, 500);
    }

    const rawText = request.method === 'GET' ? '' : await request.text();
    const query = Object.fromEntries(new URL(request.url).searchParams.entries());
    let payload = {};
    if (rawText) {
      try {
        payload = JSON.parse(rawText);
      } catch {
        const params = new URLSearchParams(rawText);
        payload = Object.fromEntries(params.entries());
      }
    }

    const transactionId =
      extractWebhookTransactionId(payload) || extractWebhookTransactionId(query);
    if (!transactionId) {
      return jsonResponse({ error: 'Missing transaction_id in webhook payload.' }, 400);
    }

    // NEVER trust payload.status or payload.amount; always re-verify with EmonPay Verify API.
    const verifyCall = await verifyWithEmonPayApi({
      apiKey,
      transactionId,
    });

    if (!verifyCall.ok) {
      return jsonResponse(
        {
          error:
            verifyCall.raw?.message ||
            verifyCall.raw?.error ||
            `EmonPay Verify API failed (${verifyCall.statusCode}).`,
        },
        502
      );
    }

    const fb = createFirebaseClients(env);
    const verifiedFields = extractVerifyFields(verifyCall.raw);
    const orderId = verifiedFields.orderId || extractWebhookOrderId(payload) || extractWebhookOrderId(query);

    const txnDoc = await resolvePaymentTransactionDoc({
      fb,
      orderId,
      transactionId: verifiedFields.transactionId || transactionId,
    });

    if (!txnDoc.exists) {
      return jsonResponse(
        { error: 'Matching order record not found for EmonPay webhook.' },
        404
      );
    }

    const expectedAmount = Number(txnDoc.data?.amount ?? 0);
    const storedTxnId = sanitizeText(txnDoc.data?.txnId, 120);
    const payloadSummary = summarizeVerifyPayload(verifyCall.raw);
    const validation = validateEmonPayVerifyResult(verifyCall.raw, {
      expectedAmount,
      expectedOrderId: txnDoc.id,
      expectedTransactionId: storedTxnId,
      allowMissingOrderIdFallback: Boolean(storedTxnId),
    });

    console.log('[emonpay/webhook] validation:', {
      orderId: txnDoc.id,
      type: txnDoc.data?.type || 'order',
      status: payloadSummary.status,
      amount: payloadSummary.amount,
      expectedAmount,
      orderIdSource: payloadSummary.orderIdSource,
      hasStoredTxnId: Boolean(storedTxnId),
      ok: validation.ok,
      reason: validation.ok ? 'OK' : validation.reason,
      usedOrderIdFallback: Boolean(validation.usedOrderIdFallback),
    });

    if (validation.ok && validation.usedOrderIdFallback) {
      console.warn('[emonpay/webhook] WARNING: order reference absent from EmonPay verify response; matched via status=COMPLETED, amount, and stored create-time transaction_id.', {
        orderId: txnDoc.id,
        amount: validation.paidAmount,
      });
    }

    if (!validation.ok) {
      if (['FAILED', 'CANCELLED', 'CANCELED', 'EXPIRED'].includes(verifiedFields.status)) {
        await markEmonPayFailed({
          fb,
          txnDocId: txnDoc.id,
          transactionId: verifiedFields.transactionId || transactionId,
          reason: validation.error,
        });
        return jsonResponse({
          ok: false,
          ignored: true,
          status: verifiedFields.status,
          error: validation.error,
        });
      }

      const httpStatus =
        validation.reason === 'AMOUNT_MISMATCH' ||
        validation.reason === 'ORDER_ID_MISMATCH' ||
        validation.reason === 'TRANSACTION_ID_MISMATCH' ||
        validation.reason === 'MISSING_ORDER_ID_NO_STORED_TXN'
          ? 400
          : 200;
      return jsonResponse(
        {
          ok: false,
          ignored: validation.reason === 'STATUS_NOT_COMPLETED',
          status: verifiedFields.status,
          reason: validation.reason,
          error: validation.error,
        },
        httpStatus
      );
    }

    const result = await finalizeEmonPayTransaction({
      fb,
      env,
      txnDocId: txnDoc.id,
      verifyResult: {
        ...validation,
        transactionId: validation.transactionId || transactionId,
      },
      source: 'webhook',
    });

    return jsonResponse({
      ok: true,
      alreadyProcessed: result.alreadyProcessed,
      orderId: result.orderId,
      transactionId: result.transactionId,
      paidAmount: result.paidAmount,
      status: result.orderStatus,
    });
  } catch (err) {
    console.error('EmonPay webhook error:', err);
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Internal webhook handler error.' },
      err?.statusCode || 500
    );
  }
}
