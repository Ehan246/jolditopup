// Server-side checks shared by the order and payment creation endpoints.

const isOn = (v) => v === true || v === 'true';

/** Error message while maintenance is on (admins pass). Throws if the flag cannot be read. */
export async function maintenanceError(fb, user) {
  const m = await fb.rtdbGet('settings/maintenance');
  if (!isOn(m?.enabled)) return '';
  if (user && (await fb.isUserAdmin(user.uid, user.email, user.emailVerified))) return '';
  return 'We are under maintenance. Please try again later.';
}

const toMethodId = (raw) =>
  String(raw).trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);

/** Same rules the checkout page uses to decide which manual methods to show. */
export function activeManualMethodIds(raw) {
  const list = Array.isArray(raw)
    ? raw
    : Object.entries(raw || {}).map(([id, v]) => (v && typeof v === 'object' ? { id, ...v } : v));
  const seen = new Set();
  const active = new Set();
  for (const m of list) {
    const name = typeof m?.name === 'string' ? m.name.trim() : '';
    if (!name) continue;
    const id = toMethodId((typeof m.id === 'string' && m.id.trim()) || name);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    if (m.active === false || id === 'wallet' || String(m.type).toLowerCase() === 'wallet') continue;
    if (String(m.type).toLowerCase() === 'qr' && !(m.qrImageUrl || m.logoUrl)) continue;
    active.add(id);
  }
  return active;
}

export const trxKey = (trxId) => String(trxId).toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Finds TrxIDs used before the trxIds collection existed (orders and manual deposits). */
export async function trxIdUsedBefore(fb, trxId) {
  const variants = [...new Set([trxId, trxId.toUpperCase(), trxId.toLowerCase()])];
  for (const collectionId of ['orders', 'deposits']) {
    for (const value of variants) {
      const rows = await fb.fsRunQuery({
        from: [{ collectionId }],
        where: {
          fieldFilter: { field: { fieldPath: 'trxId' }, op: 'EQUAL', value: { stringValue: value } },
        },
        limit: 1,
      });
      if (rows.length > 0) return true;
    }
  }
  return false;
}
