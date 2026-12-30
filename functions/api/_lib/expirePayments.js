// Expires abandoned EmonPay payments and releases their reserved coupons.
import { validateEmonPayVerifyResult, extractVerifyFields } from './emonpayLogic.js';
import {
  finalizeEmonPayTransaction,
  markEmonPayFailed,
  verifyWithEmonPayApi,
} from './fulfillment.js';

export const PAYMENT_EXPIRY_MS = 60 * 60 * 1000;

const defaultDeps = {
  verify: verifyWithEmonPayApi,
  finalize: finalizeEmonPayTransaction,
  fail: markEmonPayFailed,
};

export function isStalePayment(data, nowMs = Date.now()) {
  const createdMs = Date.parse(data?.createdAt);
  return (
    data?.gateway === 'emonpay' &&
    data.status === 'Pending' &&
    data.processed !== true &&
    Number.isFinite(createdMs) &&
    nowMs - createdMs > PAYMENT_EXPIRY_MS
  );
}

// `limit` stays small: each expiry costs several Cloudflare subrequests.
export async function expireStalePayments({ fb, env, limit = 1, nowMs = Date.now(), deps = defaultDeps }) {
  const apiKey = String(env?.EMONPAY_API_KEY || '').trim();
  if (!apiKey) return { expired: 0, completed: 0 };

  const rows = await fb.fsRunQuery({
    from: [{ collectionId: 'paymentTransactions' }],
    where: {
      fieldFilter: { field: { fieldPath: 'status' }, op: 'EQUAL', value: { stringValue: 'Pending' } },
    },
    limit: 100,
  });
  // Shuffled so one unverifiable record cannot block the others
  const stale = rows
    .filter((row) => isStalePayment(row.data, nowMs))
    .sort(() => Math.random() - 0.5)
    .slice(0, limit);

  const result = { expired: 0, completed: 0 };
  for (const row of stale) {
    try {
      const txnId = String(row.data.txnId || '').trim();
      if (txnId) {
        // Never expire a payment the gateway says is paid, or when we cannot ask it
        const call = await deps.verify({ apiKey, transactionId: txnId });
        if ([401, 403, 429].includes(call.statusCode) || call.statusCode >= 500) continue;
        if (extractVerifyFields(call.raw).status === 'COMPLETED') {
          const check = validateEmonPayVerifyResult(call.raw, {
            expectedAmount: Number(row.data.amount),
            expectedOrderId: row.id,
            expectedTransactionId: txnId,
            allowMissingOrderIdFallback: true,
          });
          if (check.ok) {
            await deps.finalize({
              fb,
              env,
              txnDocId: row.id,
              verifyResult: { ...check, transactionId: check.transactionId || txnId },
              source: 'expiry',
            });
            result.completed += 1;
          }
          continue; // paid but mismatched: leave for admin review
        }
      }
      await deps.fail({ fb, txnDocId: row.id, reason: 'Payment not completed within 60 minutes.' });
      result.expired += 1;
    } catch (err) {
      console.warn('[expire-payments] skipped:', { orderId: row.id, error: err.message });
    }
  }
  return result;
}

/** Runs after the response so it never delays or fails a customer's request. */
export function expireInBackground(context, fb) {
  const task = expireStalePayments({ fb, env: context.env }).catch((err) => {
    console.warn('[expire-payments] failed:', err.message);
  });
  context.waitUntil?.(task);
}
