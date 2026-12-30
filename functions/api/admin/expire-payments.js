import { authenticateAdminRequest } from '../_lib/dangerZone.js';
import { expireStalePayments } from '../_lib/expirePayments.js';
import { jsonResponse } from '../_lib/emonpayLogic.js';

export async function onRequestPost({ request, env }) {
  try {
    const auth = await authenticateAdminRequest(request, env);
    if (!auth.ok) {
      return auth.response || jsonResponse({ error: 'Admin privileges required.' }, 403);
    }
    const { createFirebaseClients } = await import('../_lib/firebase.js');
    const result = await expireStalePayments({ fb: createFirebaseClients(env), env, limit: 3 });
    return jsonResponse({ ok: true, ...result });
  } catch (err) {
    console.error('[admin/expire-payments] error:', err.message);
    return jsonResponse({ error: 'Unable to expire old payments.' }, 500);
  }
}
