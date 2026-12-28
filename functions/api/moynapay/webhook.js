import { createFirebaseClients } from '../_lib/firebase.js';
import {
  extractVerifyFields,
  extractWebhookOrderId,
  extractWebhookTransactionId,
  jsonResponse,
  validateMoynaPayVerifyResult,
} from '../_lib/moynapayLogic.js';
import {
  finalizeMoynaPayTransaction,
  markMoynaPayFailed,
  resolvePaymentTransactionDoc,
  verifyWithMoynaPayApi,
} from '../_lib/fulfillment.js';

export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    const apiKey = String(env?.MOYNAPAY_API_KEY || '').trim();
    if (!apiKey) {
      return jsonResponse({ error: 'MOYNAPAY_API_KEY is not configured.' }, 500);
    }

    const rawText = await request.text();
    let payload = {};
    if (rawText) {
      try {
        payload = JSON.parse(rawText);
      } catch {
        const params = new URLSearchParams(rawText);
        payload = Object.fromEntries(params.entries());
      }
    }

    const transactionId = extractWebhookTransactionId(payload);
    if (!transactionId) {
      return jsonResponse({ error: 'Missing transaction_id in webhook payload.' }, 400);
    }

    // NEVER trust payload.status or payload.amount; always re-verify with MoynaPay Verify API.
    const verifyCall = await verifyWithMoynaPayApi({
      apiKey,
      transactionId,
    });

    if (!verifyCall.ok) {
      return jsonResponse(
        {
          error:
            verifyCall.raw?.message ||
            verifyCall.raw?.error ||
            `MoynaPay Verify API failed (${verifyCall.statusCode}).`,
        },
        502
      );
    }

    const fb = createFirebaseClients(env);
    const verifiedFields = extractVerifyFields(verifyCall.raw);
    const orderId = verifiedFields.orderId || extractWebhookOrderId(payload);

    const txnDoc = await resolvePaymentTransactionDoc({
      fb,
      orderId,
      transactionId: verifiedFields.transactionId || transactionId,
    });

    if (!txnDoc.exists) {
      return jsonResponse(
        { error: 'Matching order record not found for MoynaPay webhook.' },
        404
      );
    }

    const expectedAmount = Number(txnDoc.data?.amount ?? 0);
    const validation = validateMoynaPayVerifyResult(verifyCall.raw, {
      expectedAmount,
      expectedOrderId: txnDoc.id,
    });

    if (!validation.ok) {
      if (['FAILED', 'CANCELLED', 'CANCELED', 'EXPIRED'].includes(verifiedFields.status)) {
        await markMoynaPayFailed({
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

      const httpStatus = validation.reason === 'AMOUNT_MISMATCH' || validation.reason === 'ORDER_ID_MISMATCH' ? 400 : 200;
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

    const result = await finalizeMoynaPayTransaction({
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
    console.error('MoynaPay webhook error:', err);
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Internal webhook handler error.' },
      err?.statusCode || 500
    );
  }
}
