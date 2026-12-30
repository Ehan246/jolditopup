import type { User } from 'firebase/auth';
import type {
  CartItem,
  MfsChannel,
  PaymentGatewayType,
  PaymentMethodConfig,
  PaymentMethodId,
  UserProfile,
} from '../types/store';
import { validateMinOrderAmount } from './orderLogic';
import { isSensitiveOrderDetailKey, REDACTED_CART_PLACEHOLDER } from './cartLogic';
import { DEFAULT_PAYMENT_METHODS } from './paymentGatewayUtils';

export type CheckoutStepNumber = 1 | 2 | 3;

export interface CheckoutStepMeta {
  step: CheckoutStepNumber;
  label: string;
  description: string;
}

export const CHECKOUT_STEPS: readonly CheckoutStepMeta[] = [
  { step: 1, label: 'Billing', description: 'Contact & address' },
  { step: 2, label: 'Order', description: 'Review items' },
  { step: 3, label: 'Payment', description: 'Complete top-up' },
] as const;

export interface BillingDetails {
  name: string;
  email: string;
  phone: string;
  address: string;
}

export type BillingFieldKey = keyof BillingDetails;

export interface BillingValidationResult {
  valid: boolean;
  fieldErrors: Partial<Record<BillingFieldKey, string>>;
  error?: string;
}

export interface CartItemOrderDisplay {
  productTitle: string;
  packageLabel: string;
  accountType: string;
  accountDetails: string;
  quantity: number;
  unitPriceBdt: number;
  lineSubtotalBdt: number;
}

export interface Step2ValidationResult {
  valid: boolean;
  error?: string;
}

export function buildInitialBillingDetails(
  user: Pick<User, 'displayName' | 'email' | 'phoneNumber'> | null,
  profile?: Partial<
    Pick<UserProfile, 'displayName' | 'email' | 'phone' | 'address'>
  > | null
): BillingDetails {
  const name = (profile?.displayName || user?.displayName || '').trim();
  const email = (profile?.email || user?.email || '').trim();
  const phone = (profile?.phone || user?.phoneNumber || '').trim();
  const address = (profile?.address || '').trim();
  return {
    name,
    email,
    phone,
    address,
  };
}

export function mergePrefilledBillingDetails(
  current: BillingDetails,
  touched: Partial<Record<BillingFieldKey, boolean>>,
  prefill: BillingDetails
): BillingDetails {
  return {
    name: touched.name || current.name.trim() ? current.name : prefill.name,
    email: touched.email || current.email.trim() ? current.email : prefill.email,
    phone: touched.phone || current.phone.trim() ? current.phone : prefill.phone,
    address:
      touched.address || current.address.trim()
        ? current.address
        : prefill.address,
  };
}

export function validateBillingDetails(
  billing: BillingDetails
): BillingValidationResult {
  const fieldErrors: Partial<Record<BillingFieldKey, string>> = {};

  const cleanName = billing.name.trim();
  if (cleanName.length < 2) {
    fieldErrors.name = 'Enter your full name (at least 2 characters).';
  } else if (cleanName.length > 80) {
    fieldErrors.name = 'Full name cannot exceed 80 characters.';
  }

  const cleanEmail = billing.email.trim();
  if (!cleanEmail) {
    fieldErrors.email = 'Enter your email address for order receipts.';
  } else if (
    cleanEmail.length > 120 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)
  ) {
    fieldErrors.email = 'Enter a valid email address.';
  }

  const rawPhone = billing.phone.trim().replace(/[\s()-]/g, '');
  const normalizedBd = rawPhone.startsWith('+88')
    ? rawPhone.slice(3)
    : rawPhone;
  const isBdMobile = /^01\d{9}$/.test(normalizedBd);
  const isIntlPhone = /^\+?\d{6,16}$/.test(rawPhone);
  if (!rawPhone) {
    fieldErrors.phone = 'Enter your phone number.';
  } else if (!isBdMobile && !isIntlPhone) {
    fieldErrors.phone =
      'Enter a valid phone number (e.g. 01712345678).';
  }

  const cleanAddress = billing.address.trim();
  if (cleanAddress.length < 5) {
    fieldErrors.address = 'Enter your billing address (at least 5 characters).';
  } else if (cleanAddress.length > 300) {
    fieldErrors.address = 'Billing address cannot exceed 300 characters.';
  }

  const firstError =
    fieldErrors.name ||
    fieldErrors.email ||
    fieldErrors.phone ||
    fieldErrors.address;

  return {
    valid: Object.keys(fieldErrors).length === 0,
    fieldErrors,
    error: firstError,
  };
}

const ACCOUNT_TYPE_KEY_REGEX =
  /account\s*(type|option)|login\s*(type|method)|platform/i;

export function extractCartItemOrderDisplay(
  item: CartItem
): CartItemOrderDisplay {
  const entries = item.orderDetails
    ? Object.entries(item.orderDetails).filter(
        ([, val]) => typeof val === 'string' && val.trim().length > 0
      )
    : [];

  let matchedAccountType = '';
  const remainingDetails: Array<[string, string]> = [];

  for (const [key, value] of entries) {
    if (!matchedAccountType && ACCOUNT_TYPE_KEY_REGEX.test(key)) {
      matchedAccountType = value.trim();
    } else {
      const cleanVal = value.trim();
      const displayValue =
        cleanVal === REDACTED_CART_PLACEHOLDER
          ? 'Re-enter required'
          : isSensitiveOrderDetailKey(key)
            ? '••••••••'
            : cleanVal;
      remainingDetails.push([key.trim(), displayValue]);
    }
  }

  const accountType =
    matchedAccountType ||
    (item.zoneId?.trim()
      ? 'Player UID & Zone ID'
      : remainingDetails.length > 0
        ? `${item.categoryLabel} Account`
        : 'Direct UID Top-Up');

  let accountDetails = '';
  if (remainingDetails.length > 0) {
    accountDetails = remainingDetails.map(([k, v]) => `${k}: ${v}`).join(' · ');
  } else if (item.playerUid && item.playerUid !== 'Custom Account') {
    accountDetails = item.zoneId?.trim()
      ? `UID: ${item.playerUid} · Zone: ${item.zoneId.trim()}`
      : `UID: ${item.playerUid}`;
  } else {
    accountDetails = 'Standard delivery';
  }

  const safeQty = Math.max(1, Math.floor(item.quantity || 1));
  const safeUnitPrice = Math.max(1, Math.round(item.unitPriceBdt || 0));

  return {
    productTitle: item.productTitle,
    packageLabel: item.packageLabel,
    accountType,
    accountDetails,
    quantity: safeQty,
    unitPriceBdt: safeUnitPrice,
    lineSubtotalBdt: safeUnitPrice * safeQty,
  };
}

export function validateStep2OrderReview(params: {
  agreedToTerms: boolean;
  totalBdt: number;
  minOrderBdt: number;
  isBanned?: boolean;
}): Step2ValidationResult {
  if (params.isBanned) {
    return {
      valid: false,
      error:
        'Your account is suspended from placing new orders. Contact Support for review.',
    };
  }

  const minCheck = validateMinOrderAmount(params.totalBdt, params.minOrderBdt);
  if (!minCheck.valid) {
    return {
      valid: false,
      error: minCheck.error ?? 'Order amount is below minimum order limit.',
    };
  }

  if (!params.agreedToTerms) {
    return {
      valid: false,
      error: 'Please agree to the terms before continuing to payment.',
    };
  }

  return { valid: true };
}

export interface CheckoutPaymentOption extends MfsChannel {
  displayLabel: string;
  senderLabel: string;
  senderPlaceholder: string;
  trxPlaceholder: string;
  extraNote?: string;
}

const DEFAULT_CHECKOUT_OPTIONS: CheckoutPaymentOption[] = [
  {
    id: 'bkash',
    name: 'bKash',
    displayLabel: 'bKash Personal',
    accountType: 'Personal Send Money',
    merchantNumber: '01798-440210',
    colorClass: 'bg-rose-600',
    badgeText: 'bK',
    senderLabel: 'Sender Number',
    senderPlaceholder: '017XXXXXXXX',
    trxPlaceholder: 'e.g. BL9K281X',
    isActive: true,
  },
  {
    id: 'nagad',
    name: 'Nagad',
    displayLabel: 'Nagad',
    accountType: 'Personal Send Money',
    merchantNumber: '01845-331902',
    colorClass: 'bg-orange-600',
    badgeText: 'Ng',
    senderLabel: 'Sender Number',
    senderPlaceholder: '018XXXXXXXX',
    trxPlaceholder: 'e.g. NG72M91K',
    isActive: true,
  },
  {
    id: 'rocket',
    name: 'Rocket',
    displayLabel: 'Rocket',
    accountType: 'Personal Send Money',
    merchantNumber: '01798-4402107',
    colorClass: 'bg-[#8c3494]',
    badgeText: 'Rk',
    senderLabel: 'Sender Number',
    senderPlaceholder: '017XXXXXXXX',
    trxPlaceholder: 'e.g. RK481920',
    isActive: true,
  },
  {
    id: 'bangla_qr',
    name: 'Bangla QR',
    displayLabel: 'Bangla QR',
    accountType: 'Scan & Pay · Any MFS or Bank App',
    merchantNumber: 'JOLDI-BDQR-01798440210',
    colorClass: 'bg-teal-600',
    badgeText: 'QR',
    senderLabel: 'Sender Number',
    senderPlaceholder: '017XXXXXXXX or Account ID',
    trxPlaceholder: 'e.g. QR904218',
    extraNote:
      'Scan the Bangla QR code from bKash, Nagad, Rocket, Upay, or any banking app, then enter your Sender Number and TrxID.',
    isActive: true,
  },
  {
    id: 'bank_transfer',
    name: 'Bank Transfer',
    displayLabel: 'Bank Transfer',
    accountType: 'City Bank · NPSB / BEFTN Instant',
    merchantNumber: '1403892014001',
    colorClass: 'bg-indigo-600',
    badgeText: 'BK',
    senderLabel: 'Sender Number',
    senderPlaceholder: 'Sender Account or Mobile No.',
    trxPlaceholder: 'e.g. NPSB849201',
    extraNote:
      'Bank: The City Bank PLC · A/C Name: JoldiTopUp Digital · Branch: Mirpur-10, Dhaka (Routing: 225262987)',
    isActive: true,
  },
];

export function buildCheckoutPaymentOptions(
  configuredChannels?: MfsChannel[]
): CheckoutPaymentOption[] {
  const byId = new Map<string, MfsChannel>();
  for (const ch of configuredChannels ?? []) {
    if (ch && ch.id) {
      byId.set(ch.id, ch);
    }
  }

  return DEFAULT_CHECKOUT_OPTIONS.map((def) => {
    const custom = byId.get(def.id);
    if (!custom || custom.isActive === false) {
      return def;
    }
    return {
      ...def,
      merchantNumber: custom.merchantNumber?.trim() || def.merchantNumber,
      accountType:
        def.id === 'bkash'
          ? 'Personal Send Money'
          : custom.accountType?.trim() || def.accountType,
    };
  });
}

export interface DynamicCheckoutPaymentOption {
  id: string;
  name: string;
  type: PaymentGatewayType;
  logoUrl: string;
  qrImageUrl?: string;
  number: string;
  accountName: string;
  instructions: string;
  shortDescription: string;
  active: boolean;
  order: number;
  colorClass: string;
  badgeText: string;
  senderLabel: string;
  senderPlaceholder: string;
  trxPlaceholder: string;
}

export function resolveGatewayQrImageUrl(
  method: Pick<PaymentMethodConfig, 'logoUrl' | 'qrImageUrl'> | null | undefined
): string {
  if (!method) return '';
  const candidates = [method.qrImageUrl, method.logoUrl];
  for (const candidate of candidates) {
    const val = typeof candidate === 'string' ? candidate.trim() : '';
    if (!val || val.length > 2000) continue;
    const lower = val.toLowerCase();
    if (
      lower.startsWith('javascript:') ||
      lower.startsWith('data:') ||
      lower.startsWith('vbscript:') ||
      lower.startsWith('file:')
    ) {
      continue;
    }
    if (/^https?:\/\//i.test(val) || val.startsWith('/')) {
      return val;
    }
  }
  return '';
}

function resolveGatewayVisualStyle(
  id: string,
  name: string,
  type: PaymentGatewayType
): { colorClass: string; badgeText: string } {
  const key = `${id} ${name}`.toLowerCase();
  if (key.includes('bkash')) {
    return { colorClass: 'bg-rose-600 text-white', badgeText: 'bK' };
  }
  if (key.includes('nagad')) {
    return { colorClass: 'bg-orange-600 text-white', badgeText: 'Ng' };
  }
  if (key.includes('rocket')) {
    return { colorClass: 'bg-[#8c3494] text-white', badgeText: 'Rk' };
  }
  if (key.includes('upay')) {
    return { colorClass: 'bg-sky-600 text-white', badgeText: 'Up' };
  }
  if (type === 'qr' || key.includes('qr')) {
    return { colorClass: 'bg-teal-600 text-white', badgeText: 'QR' };
  }
  if (type === 'bank' || key.includes('bank')) {
    return { colorClass: 'bg-indigo-600 text-white', badgeText: 'BK' };
  }
  return {
    colorClass: 'bg-[var(--primary-color)] text-[var(--primary-on)]',
    badgeText: name.trim().slice(0, 2).toUpperCase() || 'PM',
  };
}

function resolveGatewaySenderLabel(name: string, type: PaymentGatewayType): string {
  if (type === 'bank') {
    return `Sender Account / Mobile Number (${name})`;
  }
  if (type === 'qr') {
    return 'Sender Mobile or Account Number';
  }
  const cleanShort = name.replace(/\s+(personal|merchant|agent)$/i, '').trim();
  return `Enter the ${cleanShort || name} number you will pay from`;
}

function resolveGatewaySenderPlaceholder(id: string, type: PaymentGatewayType): string {
  if (type === 'bank') return 'Sender Account or Mobile No.';
  if (type === 'qr') return '017XXXXXXXX or Account ID';
  if (id.includes('nagad')) return '018XXXXXXXX';
  return '017XXXXXXXX';
}

function resolveGatewayTrxPlaceholder(id: string, type: PaymentGatewayType): string {
  if (type === 'bank') return 'e.g. NPSB849201';
  if (type === 'qr') return 'e.g. QR904218';
  if (id.includes('nagad')) return 'e.g. NG72M91K';
  if (id.includes('rocket')) return 'e.g. RK481920';
  return 'e.g. BL9K281X';
}

export type PaymentFilterTabId = 'all' | 'mfs' | 'bank';

export const PAYMENT_FILTER_TABS: ReadonlyArray<{
  id: PaymentFilterTabId;
  label: string;
}> = [
  { id: 'all', label: 'All Options' },
  { id: 'mfs', label: 'MFS' },
  { id: 'bank', label: 'Bank Transfer' },
] as const;

export interface WalletGatewayDisplay {
  active: boolean;
  name: string;
  logoUrl: string;
  shortDescription: string;
}

export function resolveWalletGatewayConfig(
  configuredMethods?: PaymentMethodConfig[]
): WalletGatewayDisplay {
  const customWallet = configuredMethods?.find(
    (m) => m && (m.id === 'wallet' || m.type === 'wallet')
  );
  if (!customWallet) {
    return {
      active: true,
      name: 'Wallet',
      logoUrl: '',
      shortDescription: 'Pay directly using your Joldi Wallet balance',
    };
  }
  return {
    active: customWallet.active !== false,
    name: customWallet.name?.trim() || 'Wallet',
    logoUrl: customWallet.logoUrl?.trim() || '',
    shortDescription:
      customWallet.shortDescription?.trim() ||
      'Pay directly using your Joldi Wallet balance',
  };
}

export function buildDynamicPaymentOptions(
  configuredMethods?: PaymentMethodConfig[]
): DynamicCheckoutPaymentOption[] {
  const source =
    configuredMethods && configuredMethods.length > 0
      ? configuredMethods
      : DEFAULT_PAYMENT_METHODS;

  return [...source]
    .filter((m) => {
      if (!m || m.active === false || m.type === 'wallet' || m.id === 'wallet') {
        return false;
      }
      if (m.type === 'qr' && !resolveGatewayQrImageUrl(m)) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      const orderA = Number.isFinite(a.order) ? a.order : 999;
      const orderB = Number.isFinite(b.order) ? b.order : 999;
      if (orderA !== orderB) return orderA - orderB;
      return a.name.localeCompare(b.name);
    })
    .map((m) => {
      const visual = resolveGatewayVisualStyle(m.id, m.name, m.type);
      const fallbackDesc =
        m.type === 'bank'
          ? 'Bank Transfer — NPSB / BEFTN Instant'
          : m.type === 'qr'
            ? 'Scan & Pay · Any MFS or Bank App'
            : 'Send Money / Cash In — within 15 minutes';
      return {
        ...m,
        shortDescription: m.shortDescription?.trim() || fallbackDesc,
        colorClass: visual.colorClass,
        badgeText: visual.badgeText,
        senderLabel: resolveGatewaySenderLabel(m.name, m.type),
        senderPlaceholder: resolveGatewaySenderPlaceholder(m.id, m.type),
        trxPlaceholder: resolveGatewayTrxPlaceholder(m.id, m.type),
      };
    });
}

export function interpolateGatewayInstructions(
  instructions: string | undefined,
  params: {
    amount: string | number;
    total?: string | number;
    method?: string;
    methodName?: string;
    number: string;
    accountName?: string;
  }
): string {
  const base = (instructions ?? '').trim();
  const amountStr = String(params.amount);
  const totalStr =
    params.total !== undefined
      ? String(params.total)
      : amountStr.replace(/^৳/, '');
  const methodStr = params.method || params.methodName || '';
  const accountStr = params.accountName || methodStr;
  if (!base) {
    return `Send ${amountStr} to ${methodStr} (${params.number}) and enter your Sender Number and TrxID below.`;
  }
  return base
    .replaceAll('{amount}', amountStr)
    .replaceAll('{total}', totalStr)
    .replaceAll('{method}', methodStr)
    .replaceAll('{number}', params.number)
    .replaceAll('{accountName}', accountStr);
}

export function formatDefaultSendMoneyInstruction(
  methodName: string,
  totalBdt: number
): string {
  const cleanMethod = methodName.trim() || 'MFS';
  const cleanTotal = Math.max(0, Math.round(totalBdt));
  return `Open your ${cleanMethod} app, choose Send Money, then send exactly ৳${cleanTotal} BDT.`;
}

export function validateSenderSubmission(
  methodId: PaymentMethodId | '',
  senderNumber: string,
  gatewayType?: PaymentGatewayType
): { valid: boolean; error?: string } {
  if (!methodId || methodId === 'wallet' || methodId === 'emonpay') {
    return { valid: true };
  }
  const clean = senderNumber.trim().replace(/[\s-]/g, '');
  if (!clean) {
    return {
      valid: false,
      error:
        gatewayType === 'bank' || gatewayType === 'qr'
          ? 'Enter your sender account or mobile number first.'
          : 'Enter your 11-digit sender mobile number first.',
    };
  }
  if (gatewayType === 'bank' || gatewayType === 'qr') {
    if (!/^[a-zA-Z0-9+]{6,32}$/.test(clean)) {
      return {
        valid: false,
        error: 'Enter 6–32 characters for sender account or mobile number.',
      };
    }
    return { valid: true };
  }
  if (!/^01\d{9}$/.test(clean)) {
    return {
      valid: false,
      error: 'Enter a valid 11-digit BD mobile number (e.g. 017XXXXXXXX).',
    };
  }
  return { valid: true };
}

export function validateTrxIdSubmission(
  trxId: string
): { valid: boolean; error?: string } {
  const clean = trxId.trim();
  if (!clean) {
    return { valid: false, error: 'Enter your Transaction ID (TrxID).' };
  }
  if (!/^[a-zA-Z0-9_-]{4,32}$/.test(clean)) {
    return {
      valid: false,
      error: 'Enter a valid Transaction ID (4–32 letters or numbers).',
    };
  }
  return { valid: true };
}

export function formatCountdownMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatPaymentMethodLabel(
  method: PaymentMethodId,
  configuredMethods?: Array<Pick<PaymentMethodConfig, 'id' | 'name'>>
): string {
  const matched = configuredMethods?.find(
    (m) => m.id.toLowerCase() === String(method).toLowerCase()
  );
  if (matched?.name) return matched.name;

  switch (method) {
    case 'wallet':
      return 'Wallet';
    case 'moynapay':
      return 'MoynaPay (Auto)';
    case 'emonpay':
      return 'JoldiTopUp Automatic Gateway';
    case 'bkash':
    case 'bkash-personal':
      return 'bKash Personal';
    case 'bkash-merchant':
      return 'bKash Merchant';
    case 'nagad':
      return 'Nagad';
    case 'nagad-personal':
      return 'Nagad Personal';
    case 'nagad-merchant':
      return 'Nagad Merchant';
    case 'rocket':
      return 'Rocket';
    case 'upay':
      return 'Upay';
    case 'bangla_qr':
      return 'Bangla QR';
    case 'bank_transfer':
      return 'Bank Transfer';
    default: {
      const defMatch = DEFAULT_PAYMENT_METHODS.find(
        (m) => m.id.toLowerCase() === String(method).toLowerCase()
      );
      if (defMatch) return defMatch.name;
      return String(method)
        .replace(/[-_]+/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());
    }
  }
}
