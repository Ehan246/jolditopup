import type {
  DepositMethodConfig,
  MfsChannel,
  PaymentGatewayType,
  PaymentMethodConfig,
} from '../types/store';

export const DEFAULT_PAYMENT_METHODS: PaymentMethodConfig[] = [
  {
    id: 'bkash-personal',
    name: 'bKash Personal',
    type: 'mfs',
    logoUrl: 'https://res.cloudinary.com/llejx9eu/image/upload/v1741876543/joldi_branding/bkash.png',
    number: '01798440210',
    accountName: 'JoldiTopUp Digital',
    instructions: 'Open your bKash app, choose Send Money, and send exactly the total amount to this personal number. Keep your TrxID ready.',
    shortDescription: 'Send Money / Cash In — within 15 minutes',
    active: true,
    order: 1,
  },
  {
    id: 'bkash-merchant',
    name: 'bKash Merchant',
    type: 'mfs',
    logoUrl: 'https://res.cloudinary.com/llejx9eu/image/upload/v1741876543/joldi_branding/bkash.png',
    number: '01798440211',
    accountName: 'JoldiTopUp Store',
    instructions: 'Open your bKash app, choose Payment / Make Payment, and pay exactly the total amount to this merchant number.',
    shortDescription: 'Make Payment — instant verification',
    active: true,
    order: 2,
  },
  {
    id: 'nagad-personal',
    name: 'Nagad Personal',
    type: 'mfs',
    logoUrl: 'https://res.cloudinary.com/llejx9eu/image/upload/v1741876543/joldi_branding/nagad.png',
    number: '01845331902',
    accountName: 'JoldiTopUp Digital',
    instructions: 'Open your Nagad app, choose Send Money, and send exactly the total amount to this personal number.',
    shortDescription: 'Send Money / Cash In — 24/7 active',
    active: true,
    order: 3,
  },
  {
    id: 'nagad-merchant',
    name: 'Nagad Merchant',
    type: 'mfs',
    logoUrl: 'https://res.cloudinary.com/llejx9eu/image/upload/v1741876543/joldi_branding/nagad.png',
    number: '01845331903',
    accountName: 'JoldiTopUp Store',
    instructions: 'Open your Nagad app, choose Merchant Pay, and pay exactly the total amount.',
    shortDescription: 'Merchant Pay — secure automated tracking',
    active: true,
    order: 4,
  },
  {
    id: 'rocket',
    name: 'Rocket',
    type: 'mfs',
    logoUrl: 'https://res.cloudinary.com/llejx9eu/image/upload/v1741876543/joldi_branding/rocket.png',
    number: '017984402107',
    accountName: 'JoldiTopUp Digital',
    instructions: 'Open your Rocket app or dial *322#, choose Send Money, and send the exact total amount.',
    shortDescription: 'Send Money — DBBL Rocket network',
    active: true,
    order: 5,
  },
  {
    id: 'bangla_qr',
    name: 'Bangla QR',
    type: 'qr',
    logoUrl: 'https://res.cloudinary.com/llejx9eu/image/upload/v1741876543/joldi_branding/qr.png',
    number: 'JOLDI-BDQR-01798440210',
    accountName: 'JoldiTopUp Universal QR',
    instructions: 'Scan the Bangla QR code using bKash, Nagad, Rocket, Upay, or any bank app, then enter your Sender Number and TrxID.',
    shortDescription: 'Scan & Pay · Any MFS or Bank App',
    active: true,
    order: 6,
  },
  {
    id: 'bank_transfer',
    name: 'Bank Transfer',
    type: 'bank',
    logoUrl: 'https://res.cloudinary.com/llejx9eu/image/upload/v1741876543/joldi_branding/bank.png',
    number: '1403892014001',
    accountName: 'JoldiTopUp Digital (City Bank PLC)',
    instructions: 'Bank: The City Bank PLC · Branch: Mirpur-10, Dhaka · Routing: 225262987. Transfer via NPSB/BEFTN instant.',
    shortDescription: 'City Bank · NPSB / BEFTN Instant',
    active: true,
    order: 7,
  },
];

export function normalizePaymentMethodsRtdb(
  raw: unknown,
  exists: boolean,
  fallback: PaymentMethodConfig[] = DEFAULT_PAYMENT_METHODS
): PaymentMethodConfig[] {
  const cloneFallback = () =>
    [...fallback].map((m, idx) => ({
      ...m,
      order: Number.isFinite(m.order) ? m.order : idx + 1,
      active: m.active !== false,
    })).sort((a, b) => a.order - b.order);

  if (!exists || raw === null || raw === undefined) {
    return cloneFallback();
  }

  const rawList = Array.isArray(raw)
    ? raw
    : typeof raw === 'object'
      ? Object.entries(raw as Record<string, unknown>).map(([key, val]) =>
          val && typeof val === 'object'
            ? { id: key, ...(val as Record<string, unknown>) }
            : val
        )
      : [];

  const parsed: PaymentMethodConfig[] = [];
  const seenIds = new Set<string>();

  rawList.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const obj = item as Record<string, unknown>;
    const rawName = typeof obj.name === 'string' ? obj.name.trim().slice(0, 80) : '';
    if (!rawName) return;

    const rawIdInput =
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.trim()
        : rawName;
    const cleanId = rawIdInput
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64);

    if (!cleanId || seenIds.has(cleanId)) return;
    seenIds.add(cleanId);

    const typeVal = String(obj.type ?? 'mfs').trim().toLowerCase();
    const type: PaymentMethodConfig['type'] =
      typeVal === 'bank' || typeVal === 'qr' || typeVal === 'wallet' || typeVal === 'mfs'
        ? typeVal
        : 'mfs';

    const logoUrl = typeof obj.logoUrl === 'string' ? obj.logoUrl.trim().slice(0, 500) : '';
    const number = typeof obj.number === 'string' ? obj.number.trim().slice(0, 60) : '';
    const accountName = typeof obj.accountName === 'string' ? obj.accountName.trim().slice(0, 100) : '';
    const instructions = typeof obj.instructions === 'string' ? obj.instructions.trim().slice(0, 500) : '';
    const shortDescription = typeof obj.shortDescription === 'string' ? obj.shortDescription.trim().slice(0, 200) : '';

    const orderNum = Number(obj.order);
    const order = Number.isFinite(orderNum) ? Math.round(orderNum) : idx + 1;

    parsed.push({
      id: cleanId,
      name: rawName,
      type,
      logoUrl,
      number,
      accountName,
      instructions,
      shortDescription,
      active: obj.active !== false,
      order,
    });
  });

  if (parsed.length === 0) {
    return cloneFallback();
  }

  return parsed.sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order;
    return a.name.localeCompare(b.name);
  });
}

export function validatePaymentMethodInput(
  input: {
    name: string;
    id: string;
    type: string;
    number: string;
    accountName: string;
    instructions: string;
    shortDescription: string;
  },
  existing: PaymentMethodConfig[],
  editingId?: string
): { valid: boolean; error?: string } {
  const name = input.name.trim();
  if (!name) {
    return { valid: false, error: 'Payment method name is required.' };
  }
  const cleanId = input.id.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-');
  if (!cleanId) {
    return { valid: false, error: 'Valid payment method ID slug is required.' };
  }
  const duplicate = existing.find(
    (m) => m.id.toLowerCase() === cleanId && m.id !== editingId
  );
  if (duplicate) {
    return { valid: false, error: `A payment method with ID "${cleanId}" already exists.` };
  }
  if (!input.number.trim()) {
    return { valid: false, error: 'Receiving account number / identifier is required.' };
  }

  return { valid: true };
}

export const DEFAULT_DEPOSIT_METHODS: DepositMethodConfig[] = [
  {
    id: 'deposit-bkash-personal',
    name: 'bKash Personal',
    type: 'bKash',
    logoUrl: 'https://res.cloudinary.com/llejx9eu/image/upload/v1741876543/joldi_branding/bkash.png',
    number: '01798440210',
    accountName: 'JoldiTopUp Digital',
    instructions: 'Send Money to this bKash personal number, then provide your sender number and TrxID.',
    shortDescription: 'Send Money / Cash In',
    minAmount: 100,
    maxAmount: 25000,
    active: true,
    order: 1,
  },
  {
    id: 'deposit-nagad-personal',
    name: 'Nagad Personal',
    type: 'Nagad',
    logoUrl: 'https://res.cloudinary.com/llejx9eu/image/upload/v1741876543/joldi_branding/nagad.png',
    number: '01845331902',
    accountName: 'JoldiTopUp Digital',
    instructions: 'Send Money to this Nagad personal number, then provide your sender number and TrxID.',
    shortDescription: 'Send Money / Cash In',
    minAmount: 100,
    maxAmount: 25000,
    active: true,
    order: 2,
  },
  {
    id: 'deposit-rocket',
    name: 'Rocket',
    type: 'Rocket',
    logoUrl: 'https://res.cloudinary.com/llejx9eu/image/upload/v1741876543/joldi_branding/rocket.png',
    number: '017984402107',
    accountName: 'JoldiTopUp Digital',
    instructions: 'Send Money to this Rocket account, then provide your sender number and TrxID.',
    shortDescription: 'DBBL Rocket network',
    minAmount: 200,
    maxAmount: 25000,
    active: true,
    order: 3,
  },
  {
    id: 'deposit-bank',
    name: 'Bank Transfer',
    type: 'Bank',
    logoUrl: 'https://res.cloudinary.com/llejx9eu/image/upload/v1741876543/joldi_branding/bank.png',
    number: '1403892014001',
    accountName: 'JoldiTopUp Digital (City Bank PLC)',
    instructions: 'Transfer to City Bank account, then provide your account name and reference/TrxID.',
    shortDescription: 'City Bank · NPSB / BEFTN',
    minAmount: 500,
    maxAmount: 100000,
    active: true,
    order: 4,
  },
];

export function normalizeDepositMethodsRtdb(
  raw: unknown,
  exists: boolean,
  fallback: DepositMethodConfig[] = DEFAULT_DEPOSIT_METHODS
): DepositMethodConfig[] {
  const cloneFallback = () =>
    [...fallback].map((m, idx) => ({
      ...m,
      order: Number.isFinite(m.order) ? m.order : idx + 1,
      active: m.active !== false,
      minAmount: Number.isFinite(m.minAmount) ? m.minAmount : 100,
      maxAmount: Number.isFinite(m.maxAmount) ? m.maxAmount : 25000,
    })).sort((a, b) => a.order - b.order);

  if (!exists || raw === null || raw === undefined) {
    return cloneFallback();
  }

  const rawList = Array.isArray(raw)
    ? raw
    : typeof raw === 'object'
      ? Object.entries(raw as Record<string, unknown>).map(([key, val]) =>
          val && typeof val === 'object'
            ? { id: key, ...(val as Record<string, unknown>) }
            : val
        )
      : [];

  const parsed: DepositMethodConfig[] = [];
  const seenIds = new Set<string>();

  rawList.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const obj = item as Record<string, unknown>;
    const rawName = typeof obj.name === 'string' ? obj.name.trim().slice(0, 80) : '';
    if (!rawName) return;

    const rawIdInput =
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.trim()
        : rawName;
    const cleanId = rawIdInput
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64);

    if (!cleanId || seenIds.has(cleanId)) return;
    seenIds.add(cleanId);

    const typeVal = String(obj.type ?? 'bKash').trim();
    const logoUrl = typeof obj.logoUrl === 'string' ? obj.logoUrl.trim().slice(0, 500) : '';
    const number = typeof obj.number === 'string' ? obj.number.trim().slice(0, 60) : '';
    const accountName = typeof obj.accountName === 'string' ? obj.accountName.trim().slice(0, 100) : '';
    const instructions = typeof obj.instructions === 'string' ? obj.instructions.trim().slice(0, 500) : '';
    const shortDescription = typeof obj.shortDescription === 'string' ? obj.shortDescription.trim().slice(0, 200) : '';

    const minAmount = Number(obj.minAmount);
    const maxAmount = Number(obj.maxAmount);
    const orderNum = Number(obj.order);
    const active = obj.active !== false;

    parsed.push({
      id: cleanId,
      name: rawName,
      type: typeVal || 'bKash',
      logoUrl,
      number,
      accountName,
      instructions,
      shortDescription,
      minAmount: Number.isFinite(minAmount) && minAmount >= 0 ? minAmount : 100,
      maxAmount: Number.isFinite(maxAmount) && maxAmount > 0 ? maxAmount : 25000,
      active,
      order: Number.isFinite(orderNum) ? Math.round(orderNum) : idx + 1,
    });
  });

  if (parsed.length === 0) {
    return cloneFallback();
  }

  return parsed.sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order;
    return a.name.localeCompare(b.name);
  });
}

export function validateDepositMethodInput(
  input: {
    name: string;
    id: string;
    number: string;
    minAmount: number;
    maxAmount: number;
  },
  existing: DepositMethodConfig[],
  editingId?: string
): { valid: boolean; error?: string } {
  const name = input.name.trim();
  if (!name) {
    return { valid: false, error: 'Deposit method name is required.' };
  }
  const cleanId = input.id.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-');
  if (!cleanId) {
    return { valid: false, error: 'Valid deposit method ID slug is required.' };
  }

  const duplicate = existing.find(
    (m) => m.id.toLowerCase() === cleanId && m.id !== editingId
  );
  if (duplicate) {
    return { valid: false, error: `A deposit method with ID "${cleanId}" already exists.` };
  }

  if (!input.number.trim()) {
    return { valid: false, error: 'Receiving account number is required.' };
  }

  if (!Number.isFinite(input.minAmount) || input.minAmount < 1) {
    return { valid: false, error: 'Minimum deposit amount must be at least 1 BDT.' };
  }

  if (!Number.isFinite(input.maxAmount) || input.maxAmount <= input.minAmount) {
    return { valid: false, error: 'Maximum deposit amount must be greater than minimum deposit amount.' };
  }

  return { valid: true };
}

export function resolveDepositMethodChannelType(
  method: Pick<DepositMethodConfig, 'id' | 'type' | 'accountName'>
): PaymentGatewayType {
  const combined = `${method.id} ${method.type} ${method.accountName}`.toLowerCase();
  if (combined.includes('bank')) return 'bank';
  if (combined.includes('qr')) return 'qr';
  return 'mfs';
}

export function mapMfsChannelsToDepositMethods(
  channels: MfsChannel[],
  defaultMinAmount = 100,
  defaultMaxAmount = 25000
): DepositMethodConfig[] {
  return channels.map((ch, idx) => {
    const lower = `${ch.id} ${ch.name} ${ch.accountType}`.toLowerCase();
    const inferredType: DepositMethodConfig['type'] = lower.includes('bank')
      ? 'Bank'
      : lower.includes('nagad')
        ? 'Nagad'
        : lower.includes('rocket')
          ? 'Rocket'
          : lower.includes('upay')
            ? 'Upay'
            : 'bKash';
    return {
      id: ch.id,
      name: ch.name,
      type: inferredType,
      logoUrl: '',
      number: ch.merchantNumber,
      accountName: ch.accountType || ch.name,
      instructions: '',
      shortDescription: ch.badgeText || ch.accountType || inferredType,
      minAmount: defaultMinAmount,
      maxAmount: defaultMaxAmount,
      active: ch.isActive !== false,
      order: idx + 1,
    };
  });
}

export function getActiveSortedDepositMethods(
  methods: DepositMethodConfig[]
): DepositMethodConfig[] {
  return [...methods]
    .filter((m) => m && m.active !== false && m.id !== 'wallet')
    .sort((a, b) => {
      const orderA = Number.isFinite(a.order) ? a.order : 999;
      const orderB = Number.isFinite(b.order) ? b.order : 999;
      if (orderA !== orderB) return orderA - orderB;
      return a.name.localeCompare(b.name);
    });
}
