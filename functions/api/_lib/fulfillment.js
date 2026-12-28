import {
  EMONPAY_BASE_URL,
  extractVerifyFields,
  sanitizeText,
  summarizeVerifyPayload,
} from './emonpayLogic.js';

function toSafeWebhookKey(transactionId) {
  const clean = String(transactionId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_');
  const suffix = clean.slice(0, 110);
  return suffix ? `mp_${suffix}` : '';
}

export async function verifyWithEmonPayApi({ apiKey, transactionId }) {
  const cleanKey = String(apiKey || '').trim();
  const cleanTxnId = sanitizeText(transactionId, 120);

  if (!cleanKey) {
    throw new Error('EMONPAY_API_KEY secret is not configured.');
  }
  if (!cleanTxnId) {
    throw new Error('Transaction ID is required for verification.');
  }

  const endpoint = `${EMONPAY_BASE_URL}/api/payment/verify`;
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'API-KEY': cleanKey,
  };

  let res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({ transaction_id: cleanTxnId }),
  });

  let raw = await res.json().catch(() => ({}));

  // Defensive fallback if gateway expects camelCase transactionId
  if ((res.status === 400 || res.status === 422) && !res.ok) {
    const errText = JSON.stringify(raw || {}).toLowerCase();
    if (errText.includes('transactionid') || errText.includes('transaction_id') || errText.includes('required')) {
      const retryRes = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({ transactionId: cleanTxnId }),
      });
      const retryBody = await retryRes.json().catch(() => ({}));
      if (retryRes.ok || retryRes.status !== 404) {
        res = retryRes;
        raw = retryBody;
      }
    }
  }

  const summary = summarizeVerifyPayload(raw);
  console.log('[emonpay/verify] fields:', summary.dataFields !== '(none)' ? summary.dataFields : summary.topLevelFields, {
    httpStatus: res.status,
    topLevelFields: summary.topLevelFields,
    dataFields: summary.dataFields,
    metadataType: summary.metadataType,
    metadataFields: summary.metadataFields,
    status: summary.status,
    amount: summary.amount,
    hasOrderId: summary.hasOrderId,
    orderIdSource: summary.orderIdSource,
    hasTransactionId: summary.hasTransactionId,
  });
  return {
    ok: res.ok,
    statusCode: res.status,
    raw,
  };
}

export async function resolvePaymentTransactionDoc({ fb, orderId, transactionId }) {
  const cleanOrderId = sanitizeText(orderId, 128);
  const cleanTxnId = sanitizeText(transactionId, 120);

  if (cleanOrderId) {
    const direct = await fb.fsGetDoc('paymentTransactions', cleanOrderId);
    if (direct.exists) return direct;
  }

  if (cleanTxnId) {
    const byTxn = await fb.fsRunQuery({
      from: [{ collectionId: 'paymentTransactions' }],
      where: {
        fieldFilter: {
          field: { fieldPath: 'txnId' },
          op: 'EQUAL',
          value: { stringValue: cleanTxnId },
        },
      },
      limit: 1,
    });
    if (byTxn.length > 0) {
      return { exists: true, ...byTxn[0] };
    }
  }

  if (cleanOrderId) {
    // Fallback if order exists without a paymentTransactions wrapper doc
    const ordSnap = await fb.fsGetDoc('orders', cleanOrderId);
    if (ordSnap.exists) {
      return {
        exists: true,
        id: cleanOrderId,
        name: fb.docName('paymentTransactions', cleanOrderId),
        data: {
          orderId: cleanOrderId,
          orderNumber: ordSnap.data.orderNumber || cleanOrderId,
          orderIds: [cleanOrderId],
          userId: ordSnap.data.userId || '',
          customerName: ordSnap.data.customerName || 'Customer',
          customerEmail: ordSnap.data.userEmail || ordSnap.data.billingEmail || '',
          gateway: 'emonpay',
          amount: Number(ordSnap.data.amountBdt || 0),
          currency: 'BDT',
          txnId: ordSnap.data.paymentTxnId || ordSnap.data.trxId || '',
          status: ordSnap.data.status || 'Pending',
          processed: ordSnap.data.status === 'Paid' || ordSnap.data.status === 'Processing' || ordSnap.data.status === 'Completed',
        },
        isSynthetic: true,
      };
    }
  }

  return { exists: false, id: cleanOrderId || '', data: null };
}

async function executeTopupFulfillment({ fb, env, txnDocId, orderIds, txnData, verifyResult }) {
  let targetOrderStatus = 'Processing';
  let topupError = '';

  const topupApiUrl = String(env?.TOPUP_API_URL || '').trim();
  if (topupApiUrl) {
    try {
      const headers = {
        'Content-Type': 'application/json',
      };
      if (env?.TOPUP_API_SECRET) {
        headers.Authorization = `Bearer ${String(env.TOPUP_API_SECRET).trim()}`;
      }
      const apiRes = await fetch(topupApiUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          orderId: txnDocId,
          orderNumber: txnData?.orderNumber || txnDocId,
          orderIds,
          transactionId: verifyResult.transactionId,
          paidAmount: verifyResult.paidAmount,
          userId: txnData?.userId || '',
        }),
      });
      const apiBody = await apiRes.json().catch(() => ({}));
      if (!apiRes.ok) {
        topupError = `TopUp API returned HTTP ${apiRes.status}`;
        targetOrderStatus = 'Paid';
      } else if (String(apiBody?.status || '').toUpperCase() === 'COMPLETED') {
        targetOrderStatus = 'Completed';
      } else {
        targetOrderStatus = 'Processing';
      }
    } catch (err) {
      topupError = err instanceof Error ? err.message : 'TopUp API dispatch failed';
      targetOrderStatus = 'Paid';
    }
  }

  // Transition verified Paid orders into JoldiTopUp's Processing/Completed queue (or preserve Paid if external TopUp API errored).
  const writes = [];
  for (const oid of orderIds) {
    writes.push(
      fb.makePatchWrite(
        'orders',
        oid,
        { status: targetOrderStatus },
        ['updatedAt']
      )
    );
    const feedSnap = await fb.fsGetDoc('recentFeed', `feed_${oid}`);
    if (feedSnap.exists) {
      writes.push(
        fb.makePatchWrite(
          'recentFeed',
          `feed_${oid}`,
          { status: targetOrderStatus },
          ['updatedAt']
        )
      );
    }
  }

  const txnPatch = {
    status: targetOrderStatus,
    ...(topupError ? { fulfillmentNote: sanitizeText(topupError, 240) } : {}),
  };
  writes.push(fb.makePatchWrite('paymentTransactions', txnDocId, txnPatch, ['updatedAt']));

  if (writes.length > 0) {
    await fb.fsCommit(writes);
  }

  return {
    orderStatus: targetOrderStatus,
    topupError,
  };
}

export async function finalizeEmonPayTransaction({
  fb,
  env,
  txnDocId,
  verifyResult,
  source = 'verify',
}) {
  const effectiveTxnId = sanitizeText(verifyResult.transactionId, 120);
  const webhookKey = toSafeWebhookKey(effectiveTxnId);
  if (!webhookKey) {
    const err = new Error('Verified payment did not include a valid transaction ID.');
    err.statusCode = 400;
    throw err;
  }

  // The type comes from our own server-written record, never from the client or gateway.
  const record = await fb.fsGetDoc('paymentTransactions', txnDocId);
  if (record.data?.type === 'deposit') {
    return finalizeDeposit({ fb, txnDocId, verifyResult, webhookKey, effectiveTxnId, source });
  }

  let orderIds = [txnDocId];
  let txnDataSnapshot = null;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const txId = await fb.fsBeginTransaction();
    try {
      const [webhookSnap, txnSnap] = await Promise.all([
        fb.fsGetDoc('paymentWebhooks', webhookKey, txId),
        fb.fsGetDoc('paymentTransactions', txnDocId, txId),
      ]);

      if (webhookSnap.exists) {
        await fb.fsRollback(txId);
        const existingOrderId = webhookSnap.data?.orderId || '';
        if (existingOrderId && existingOrderId !== txnDocId) {
          const conflictErr = new Error(
            'This EmonPay transaction ID has already been applied to a different order.'
          );
          conflictErr.statusCode = 409;
          throw conflictErr;
        }
        const currentStatus = txnSnap.exists ? txnSnap.data?.status || 'Processing' : 'Processing';
        return {
          alreadyProcessed: true,
          orderId: txnDocId,
          transactionId: effectiveTxnId,
          paidAmount: Number(webhookSnap.data?.amount ?? verifyResult.paidAmount),
          orderStatus: currentStatus,
          orderIds: Array.isArray(txnSnap.data?.orderIds) ? txnSnap.data.orderIds : [txnDocId],
        };
      }

      if (!txnSnap.exists) {
        await fb.fsRollback(txId);
        const notFoundErr = new Error(`Order payment record "${txnDocId}" was not found.`);
        notFoundErr.statusCode = 404;
        throw notFoundErr;
      }

      txnDataSnapshot = txnSnap.data || {};
      if (txnDataSnapshot.processed === true) {
        await fb.fsRollback(txId);
        return {
          alreadyProcessed: true,
          orderId: txnDocId,
          transactionId: txnDataSnapshot.txnId || effectiveTxnId,
          paidAmount: Number(txnDataSnapshot.paidAmount ?? txnDataSnapshot.amount ?? verifyResult.paidAmount),
          orderStatus: txnDataSnapshot.status || 'Processing',
          orderIds: Array.isArray(txnDataSnapshot.orderIds)
            ? txnDataSnapshot.orderIds
            : [txnDocId],
        };
      }

      const expectedAmount = Number(txnDataSnapshot.amount ?? 0);
      if (
        !Number.isFinite(expectedAmount) ||
        expectedAmount <= 0 ||
        Math.abs(verifyResult.paidAmount - expectedAmount) > 0.01
      ) {
        await fb.fsRollback(txId);
        const mismatchErr = new Error(
          `Paid amount (৳${verifyResult.paidAmount}) does not match expected total (৳${expectedAmount}).`
        );
        mismatchErr.statusCode = 400;
        throw mismatchErr;
      }

      orderIds =
        Array.isArray(txnDataSnapshot.orderIds) && txnDataSnapshot.orderIds.length > 0
          ? txnDataSnapshot.orderIds
          : [txnDocId];

      const orderSnaps = await Promise.all(
        orderIds.map((oid) => fb.fsGetDoc('orders', oid, txId))
      );
      const feedSnaps = await Promise.all(
        orderIds.map((oid) => fb.fsGetDoc('recentFeed', `feed_${oid}`, txId))
      );

      const cartSnap = txnDataSnapshot.userId
        ? await fb.fsGetDoc('carts', txnDataSnapshot.userId, txId)
        : { exists: false };

      const couponCode = sanitizeText(txnDataSnapshot.couponCode || '', 32).toUpperCase();
      const couponSnap = couponCode ? await fb.fsGetDoc('coupons', couponCode, txId) : { exists: false };
      const usageDocId = couponCode ? `cu_${txnDocId}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128) : '';
      const couponUsageSnap = usageDocId
        ? await fb.fsGetDoc('couponUsages', usageDocId, txId)
        : { exists: false };

      const nowIso = new Date().toISOString();
      const writes = [];

      // 1. Atomic webhook idempotency ledger (fails commit if webhookKey concurrently created)
      writes.push(
        fb.makeSetWrite(
          'paymentWebhooks',
          webhookKey,
          {
            webhookKey,
            orderId: txnDocId,
            txnId: effectiveTxnId,
            amount: verifyResult.paidAmount,
            status: 'COMPLETED',
            source,
            processedAt: nowIso,
          },
          ['updatedAt'],
          { exists: false }
        )
      );

      // 2. Mark every linked order Paid with gateway txn details
      for (let i = 0; i < orderIds.length; i += 1) {
        const oid = orderIds[i];
        const ordSnap = orderSnaps[i];
        const feedSnap = feedSnaps[i];
        const paidShare =
          orderIds.length === 1
            ? verifyResult.paidAmount
            : Number(ordSnap.data?.amountBdt ?? 0);

        if (ordSnap.exists) {
          writes.push(
            fb.makePatchWrite(
              'orders',
              oid,
              {
                status: 'Paid',
                paymentMethod: 'emonpay',
                trxId: effectiveTxnId.slice(0, 40),
                paymentTxnId: effectiveTxnId,
                paidAmount: paidShare,
              },
              ['paidAt', 'updatedAt']
            )
          );
        }

        if (feedSnap.exists) {
          writes.push(
            fb.makePatchWrite(
              'recentFeed',
              `feed_${oid}`,
              { status: 'Paid' },
              ['updatedAt']
            )
          );
        }
      }

      // 3. Record coupon redemption upon confirmed payment
      if (couponCode && couponSnap.exists && !couponUsageSnap.exists) {
        const currentUsed = Number(couponSnap.data?.usedCount ?? 0);
        writes.push(
          fb.makePatchWrite(
            'coupons',
            couponCode,
            { usedCount: currentUsed + 1 },
            ['updatedAt']
          )
        );
        writes.push(
          fb.makeSetWrite(
            'couponUsages',
            usageDocId,
            {
              couponId: couponCode,
              couponCode,
              userId: txnDataSnapshot.userId || '',
              orderId: orderIds[0],
              orderNumber: txnDataSnapshot.orderNumber || orderIds[0],
              discountBdt: Number(txnDataSnapshot.discountBdt ?? 0),
            },
            ['createdAt']
          )
        );
      }

      // 4. Clear user's synced cart once paid
      if (cartSnap.exists && txnDataSnapshot.userId) {
        writes.push(
          fb.makePatchWrite(
            'carts',
            txnDataSnapshot.userId,
            { items: [], couponCode: '' },
            ['updatedAt']
          )
        );
      }

      // 5. Update paymentTransaction ledger as Paid + processed
      writes.push(
        fb.makePatchWrite(
          'paymentTransactions',
          txnDocId,
          {
            txnId: effectiveTxnId,
            paidAmount: verifyResult.paidAmount,
            status: 'Paid',
            processed: true,
            source,
            paymentMethodLabel: verifyResult.parsed?.paymentMethodLabel || 'emonpay',
          },
          ['paidAt', 'updatedAt']
        )
      );

      await fb.fsCommit(writes, txId);
      break;
    } catch (err) {
      await fb.fsRollback(txId);
      if (
        (err.code === 'ABORTED' || err.code === 'ALREADY_EXISTS' || err.status === 409) &&
        attempt < 2
      ) {
        continue;
      }
      throw err;
    }
  }

  // Trigger existing TopUp fulfillment pipeline outside the payment lock
  const fulfillment = await executeTopupFulfillment({
    fb,
    env,
    txnDocId,
    orderIds,
    txnData: txnDataSnapshot,
    verifyResult,
  });

  return {
    alreadyProcessed: false,
    orderId: txnDocId,
    transactionId: effectiveTxnId,
    paidAmount: verifyResult.paidAmount,
    orderStatus: fulfillment.orderStatus,
    orderIds,
    topupError: fulfillment.topupError,
  };
}

function fail(message, statusCode) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

// Credits the wallet exactly once: balance, ledger, deposit record and flag commit atomically.
async function finalizeDeposit({ fb, txnDocId, verifyResult, webhookKey, effectiveTxnId, source }) {
  const verifiedOrderId = sanitizeText(verifyResult.parsed?.orderId, 128);
  const usingFallback = !verifiedOrderId && verifyResult.usedOrderIdFallback === true;

  if (verifyResult.status !== 'COMPLETED') {
    throw fail('EmonPay did not confirm a completed payment for this deposit reference.', 400);
  }
  if (verifiedOrderId && verifiedOrderId !== txnDocId) {
    throw fail('EmonPay did not confirm a completed payment for this deposit reference.', 400);
  }
  if (!verifiedOrderId && !usingFallback) {
    throw fail('EmonPay did not confirm a completed payment for this deposit reference.', 400);
  }

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const txId = await fb.fsBeginTransaction();
    try {
      const [ledger, txn] = await Promise.all([
        fb.fsGetDoc('paymentWebhooks', webhookKey, txId),
        fb.fsGetDoc('paymentTransactions', txnDocId, txId),
      ]);
      const data = txn.data || {};
      const done = {
        type: 'deposit',
        orderId: txnDocId,
        orderIds: [],
        transactionId: effectiveTxnId,
        paidAmount: Number(data.amount),
        orderStatus: 'Completed',
      };

      if (ledger.exists && ledger.data?.orderId !== txnDocId) {
        throw fail('This EmonPay transaction ID has already been used.', 409);
      }
      if (ledger.exists || data.processed === true) {
        await fb.fsRollback(txId);
        return { ...done, alreadyProcessed: true };
      }
      if (!(data.amount > 0) || Math.abs(verifyResult.paidAmount - data.amount) > 0.01) {
        throw fail(`Paid amount (৳${verifyResult.paidAmount}) does not match deposit (৳${data.amount}).`, 400);
      }

      if (usingFallback) {
        const storedTxnId = sanitizeText(data.txnId, 120);
        if (!storedTxnId || storedTxnId !== effectiveTxnId) {
          throw fail('Deposit transaction ID does not match the transaction created for this deposit.', 400);
        }
        console.warn('[emonpay/deposit] Crediting wallet via missing-order-id fallback (status=COMPLETED, amount+storedTxnId matched):', {
          depositId: txnDocId,
          amount: data.amount,
          source,
        });
      }

      const user = await fb.fsGetDoc('users', data.userId, txId);
      if (!user.exists) throw fail('Wallet account was not found.', 404);
      const balance = Math.round((Number(user.data?.walletBalance ?? 0) + data.amount) * 100) / 100;

      await fb.fsCommit(
        [
          fb.makeSetWrite(
            'paymentWebhooks',
            webhookKey,
            {
              webhookKey, orderId: txnDocId, txnId: effectiveTxnId,
              amount: data.amount, status: 'COMPLETED', source,
            },
            ['processedAt'],
            { exists: false }
          ),
          fb.makePatchWrite('users', data.userId, { walletBalance: balance }, ['updatedAt'], {
            exists: true,
          }),
          fb.makeSetWrite(
            'deposits',
            txnDocId,
            {
              depositNumber: data.orderNumber,
              userId: data.userId,
              userEmail: data.customerEmail,
              userName: data.customerName,
              method: 'emonpay',
              amountBdt: data.amount,
              senderNumber: 'EmonPay',
              trxId: effectiveTxnId.slice(0, 40),
              status: 'Completed',
            },
            ['createdAt', 'updatedAt', 'paidAt'],
            { exists: false }
          ),
          fb.makePatchWrite(
            'paymentTransactions',
            txnDocId,
            {
              txnId: effectiveTxnId,
              paidAmount: verifyResult.paidAmount,
              status: 'Completed',
              processed: true,
              source,
            },
            ['paidAt', 'updatedAt']
          ),
        ],
        txId
      );
      return { ...done, alreadyProcessed: false };
    } catch (err) {
      await fb.fsRollback(txId);
      if (['ABORTED', 'ALREADY_EXISTS'].includes(err.code) && attempt < 2) continue;
      if (err.code === 'ABORTED' && !err.statusCode) err.statusCode = 503;
      throw err;
    }
  }
  throw fail('Could not record the deposit. Please retry.', 503);
}

export async function markEmonPayFailed({
  fb,
  txnDocId,
  transactionId = '',
  reason = 'Payment failed or cancelled.',
}) {
  if (!txnDocId) return;
  const txnSnap = await fb.fsGetDoc('paymentTransactions', txnDocId);
  if (!txnSnap.exists) return;

  const data = txnSnap.data || {};
  if (data.processed === true || ['Paid', 'Processing', 'Completed'].includes(data.status)) {
    return;
  }

  const orderIds = Array.isArray(data.orderIds) && data.orderIds.length > 0 ? data.orderIds : [txnDocId];
  const writes = [];

  for (const oid of orderIds) {
    const ordSnap = await fb.fsGetDoc('orders', oid);
    if (ordSnap.exists && ordSnap.data?.status === 'Pending') {
      writes.push(
        fb.makePatchWrite(
          'orders',
          oid,
          {
            status: 'Failed',
            ...(transactionId ? { paymentTxnId: sanitizeText(transactionId, 120) } : {}),
          },
          ['updatedAt']
        )
      );
    }
    const feedSnap = await fb.fsGetDoc('recentFeed', `feed_${oid}`);
    if (feedSnap.exists && feedSnap.data?.status === 'Pending') {
      writes.push(
        fb.makePatchWrite('recentFeed', `feed_${oid}`, { status: 'Failed' }, ['updatedAt'])
      );
    }
  }

  writes.push(
    fb.makePatchWrite(
      'paymentTransactions',
      txnDocId,
      {
        status: 'Failed',
        ...(transactionId ? { txnId: sanitizeText(transactionId, 120) } : {}),
        failureReason: sanitizeText(reason, 240),
      },
      ['updatedAt']
    )
  );

  if (writes.length > 0) {
    await fb.fsCommit(writes);
  }
}

export { extractVerifyFields };
