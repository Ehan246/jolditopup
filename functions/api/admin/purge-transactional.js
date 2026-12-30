import {
  authenticateAdminRequest,
  executePurgeTransactional,
} from '../_lib/dangerZone.js';
import { jsonResponse } from '../_lib/emonpayLogic.js';

export async function onRequestPost({ request, env }) {
  try {
    const authResult = await authenticateAdminRequest(request, env);
    if (!authResult.ok) {
      return authResult.response ?? jsonResponse({ error: 'Unauthorized.' }, 401);
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return jsonResponse({ error: 'Invalid JSON request payload.' }, 400);
    }

    const summary = await executePurgeTransactional({
      fb: authResult.fb,
      confirmation: body.confirmation,
    });

    return jsonResponse({ ok: true, summary });
  } catch (err) {
    console.error('[admin/purge-transactional] error:', err);
    return jsonResponse(
      {
        error:
          err instanceof Error && err.message
            ? err.message
            : 'Failed to purge transactional data.',
      },
      err?.statusCode || 500
    );
  }
}
