import { createFirebaseClients, verifyFirebaseIdToken } from '../_lib/firebase.js';
import { jsonResponse } from '../_lib/emonpayLogic.js';
import {
  encryptSensitiveOrderDetails,
  hasSensitiveOrderDetails,
  sanitizeOrderDetailsMap,
} from '../_lib/orderCrypto.js';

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

    let body = {};
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
    }

    const rawDetails = body?.orderDetails;
    if (!rawDetails || typeof rawDetails !== 'object' || Array.isArray(rawDetails)) {
      return jsonResponse({ error: 'orderDetails must be a valid object.' }, 400);
    }

    const cleanDetails = sanitizeOrderDetailsMap(rawDetails);
    if (!hasSensitiveOrderDetails(cleanDetails)) {
      return jsonResponse({
        ok: true,
        encryptedPayload: null,
        maskedDetails: cleanDetails,
        sensitiveKeys: [],
        userId: authUser.uid,
      });
    }

    const base64Key = String(env?.ORDER_FIELD_ENCRYPTION_KEY || '').trim();
    if (!base64Key) {
      return jsonResponse(
        {
          error:
            'Server encryption key is not configured. Please contact support before submitting account password fields.',
        },
        503
      );
    }

    const result = await encryptSensitiveOrderDetails({
      orderDetails: cleanDetails,
      base64Key,
    });

    if (result.encryptedPayload && result.encryptedPayload.length > 7800) {
      return jsonResponse(
        { error: 'Submitted credential details exceed the maximum supported size.' },
        400
      );
    }

    return jsonResponse({
      ok: true,
      encryptedPayload: result.encryptedPayload,
      maskedDetails: result.maskedDetails,
      sensitiveKeys: result.sensitiveKeys,
    });
  } catch (err) {
    const code = err?.code;
    const isConfigErr = code === 'MISSING_KEY' || code === 'INVALID_KEY';
    console.error('[orders/encrypt-fields] error:', {
      code: code || 'UNKNOWN',
      message: err instanceof Error ? err.message : String(err),
    });
    return jsonResponse(
      {
        error: isConfigErr
          ? 'Server encryption key is misconfigured. Please contact support.'
          : 'Unable to securely encrypt submitted credentials.',
      },
      isConfigErr ? 503 : 500
    );
  }
}
