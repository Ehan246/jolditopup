import { createFirebaseClients, verifyFirebaseIdToken } from '../_lib/firebase.js';
import { generateDocId, jsonResponse, sanitizeText } from '../_lib/emonpayLogic.js';
import { decryptSensitiveOrderDetails } from '../_lib/orderCrypto.js';

export async function onRequestPost({ request, env }) {
  try {
    const fb = createFirebaseClients(env);
    const authHeader = request.headers.get('Authorization') || '';

    let authUser;
    try {
      authUser = await verifyFirebaseIdToken(authHeader, fb.config.projectId);
    } catch (authErr) {
      return jsonResponse(
        { error: authErr instanceof Error ? authErr.message : 'Authentication required.' },
        401
      );
    }

    const isAdmin = await fb.isUserAdmin(authUser.uid, authUser.email, authUser.emailVerified);
    if (!isAdmin) {
      return jsonResponse({ error: 'Admin privileges required.' }, 403);
    }

    let body = {};
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
    }

    const orderId = sanitizeText(body?.orderId, 128);
    const fieldLabel = sanitizeText(body?.fieldLabel, 40);
    const rawAction = String(body?.action || 'reveal');
    const actionType =
      rawAction === 'copy_order_details'
        ? 'COPY_ORDER_DETAILS'
        : rawAction === 'copy'
          ? 'COPY_ORDER_CREDENTIAL'
          : 'REVEAL_ORDER_CREDENTIAL';

    if (!orderId || !/^[A-Za-z0-9_-]+$/.test(orderId)) {
      return jsonResponse({ error: 'Valid orderId is required.' }, 400);
    }
    if (actionType !== 'COPY_ORDER_DETAILS' && !fieldLabel) {
      return jsonResponse({ error: 'fieldLabel is required.' }, 400);
    }

    const base64Key = String(env?.ORDER_FIELD_ENCRYPTION_KEY || '').trim();
    if (!base64Key) {
      return jsonResponse(
        { error: 'ORDER_FIELD_ENCRYPTION_KEY is not configured on the server.' },
        503
      );
    }

    const orderSnap = await fb.fsGetDoc('orders', orderId);
    if (!orderSnap.exists) {
      return jsonResponse({ error: 'Order not found.' }, 404);
    }

    const orderData = orderSnap.data || {};
    if (
      typeof orderData.orderDetailsEncrypted !== 'string' ||
      !orderData.orderDetailsEncrypted.trim()
    ) {
      const note =
        typeof orderData.orderDetailsPurgeNote === 'string' && orderData.orderDetailsPurgeNote
          ? orderData.orderDetailsPurgeNote
          : 'Encrypted credentials are no longer stored for this order (already purged).';
      return jsonResponse({ error: note, purged: true }, 410);
    }

    const decryptedMap = await decryptSensitiveOrderDetails({
      encryptedPayload: orderData.orderDetailsEncrypted,
      base64Key,
    });

    if (actionType !== 'COPY_ORDER_DETAILS' && !(fieldLabel in decryptedMap)) {
      return jsonResponse({ error: `Field "${fieldLabel}" is not present in encrypted data.` }, 404);
    }

    // Write immutable audit log BEFORE returning decrypted value(s)
    const logId = generateDocId('aud');
    const orderNumber = sanitizeText(orderData.orderNumber || orderId, 32);
    const loggedFieldLabel =
      actionType === 'COPY_ORDER_DETAILS'
        ? sanitizeText(Object.keys(decryptedMap).join(', ') || 'all_details', 80)
        : fieldLabel;

    await fb.fsCommit([
      fb.makeSetWrite(
        'adminAuditLogs',
        logId,
        {
          adminUid: authUser.uid,
          adminEmail: sanitizeText(authUser.email || '', 120),
          action: actionType,
          orderId,
          orderNumber,
          fieldLabel: loggedFieldLabel,
        },
        ['createdAt']
      ),
    ]);

    const responseBody =
      actionType === 'COPY_ORDER_DETAILS'
        ? {
            ok: true,
            orderId,
            values: decryptedMap,
            auditLogId: logId,
          }
        : {
            ok: true,
            orderId,
            fieldLabel,
            value: decryptedMap[fieldLabel],
            auditLogId: logId,
          };

    return new Response(JSON.stringify(responseBody), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store, no-cache, must-revalidate',
        Pragma: 'no-cache',
      },
    });
  } catch (err) {
    console.error('[orders/reveal-field] error:', {
      message: err instanceof Error ? err.message : String(err),
    });
    return jsonResponse(
      {
        error:
          err instanceof Error && err.message
            ? err.message
            : 'Unable to decrypt order credential.',
      },
      500
    );
  }
}
