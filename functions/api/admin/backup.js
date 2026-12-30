import { authenticateAdminRequest, executeBackupDatabase } from '../_lib/dangerZone.js';
import { jsonResponse } from '../_lib/emonpayLogic.js';

export async function onRequestPost({ request, env }) {
  try {
    const authResult = await authenticateAdminRequest(request, env);
    if (!authResult.ok) {
      return authResult.response ?? jsonResponse({ error: 'Unauthorized.' }, 401);
    }

    const backup = await executeBackupDatabase({
      fb: authResult.fb,
      adminUid: authResult.authUser.uid,
    });

    return jsonResponse({ ok: true, backup });
  } catch (err) {
    console.error('[admin/backup] error:', err);
    return jsonResponse(
      {
        error:
          err instanceof Error && err.message
            ? err.message
            : 'Failed to export database backup.',
      },
      err?.statusCode || 500
    );
  }
}
