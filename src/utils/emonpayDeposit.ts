export interface EmonPayDepositConfig {
  enabled: boolean;
  minAmount: number;
  maxAmount: number;
  logoUrl: string;
  displayName: string;
  shortDescription: string;
  order: number;
}

export const AUTOMATED_GATEWAY_DISPLAY_NAME = 'JoldiTopUp Automatic Gateway';
export const AUTOMATED_GATEWAY_DESCRIPTION =
  'Instant bKash, Nagad, Rocket & Card payments — auto verified.';

export const EMONPAY_DEPOSIT_DEFAULTS: EmonPayDepositConfig = {
  enabled: false,
  minAmount: 100,
  maxAmount: 50000,
  logoUrl: '',
  displayName: AUTOMATED_GATEWAY_DISPLAY_NAME,
  shortDescription: AUTOMATED_GATEWAY_DESCRIPTION,
  order: 0,
};

export function isEmonPayFlagEnabled(raw: unknown): boolean {
  return raw === true || raw === 'true';
}

export function normalizeEmonPayDeposit(raw: unknown): EmonPayDepositConfig {
  const d = (raw ?? {}) as Partial<Record<keyof EmonPayDepositConfig, unknown>>;
  const def = EMONPAY_DEPOSIT_DEFAULTS;
  const whole = (v: unknown, fallback: number) =>
    Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 500000 ? (v as number) : fallback;
  const text = (v: unknown, fallback: string) =>
    typeof v === 'string' && v.trim() ? v.trim() : fallback;
  const rawName = text(d.displayName, def.displayName);
  const displayName = /^(emonpay|moynapay)(\s+automatic\s+gateway)?$/i.test(rawName)
    ? AUTOMATED_GATEWAY_DISPLAY_NAME
    : rawName;
  const rawDesc = text(d.shortDescription, def.shortDescription);
  const shortDescription = /emonpay|moynapay/i.test(rawDesc)
    ? AUTOMATED_GATEWAY_DESCRIPTION
    : rawDesc;
  return {
    enabled: isEmonPayFlagEnabled(d.enabled),
    minAmount: whole(d.minAmount, def.minAmount),
    maxAmount: whole(d.maxAmount, def.maxAmount),
    logoUrl: text(d.logoUrl, ''),
    displayName,
    shortDescription,
    order: typeof d.order === 'number' && Number.isFinite(d.order) ? d.order : def.order,
  };
}

export function validateEmonPayDepositConfig(c: EmonPayDepositConfig): string | null {
  if (!c.displayName.trim()) return 'Display name is required.';
  if (!Number.isInteger(c.minAmount) || c.minAmount < 1) return 'Minimum must be a whole amount of at least 1.';
  if (!Number.isInteger(c.maxAmount) || c.maxAmount < c.minAmount || c.maxAmount > 500000)
    return 'Maximum must be a whole amount between the minimum and 500000.';
  if (c.logoUrl.trim() && !c.logoUrl.trim().startsWith('https://')) return 'Logo URL must start with https://';
  if (!Number.isFinite(c.order)) return 'Order must be a number.';
  return null;
}
