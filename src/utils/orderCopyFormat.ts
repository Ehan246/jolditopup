import type { OrderRecord, PaymentMethodConfig } from '../types/store';
import {
  ENCRYPTED_DETAIL_PLACEHOLDER,
  PURGED_DETAIL_PLACEHOLDER,
  isSensitiveOrderDetailKey,
} from './cartLogic';
import { formatPaymentMethodLabel } from './checkoutLogic';
import { formatBdt } from './orderLogic';

const ACCOUNT_TYPE_KEY_RE = /^(select\s*)?(account\s*type|login\s*(type|method)|platform)$/i;
const EMAIL_KEY_RE = /^(select\s*|enter\s*|your\s*)?(e-?mail|account\s*e-?mail|login\s*e-?mail|gmail)(\s*address)?$/i;
const PASSWORD_KEY_RE = /(password|passwd|passcode)/i;

export interface ExtractedOrderCredentials {
  accountType: string;
  email: string;
  hasPasswordField: boolean;
  passwordLabel: string;
  passwordRawValue: string;
  passwordDisplayValue: string;
  passwordState: 'plaintext' | 'decrypting' | 'purged' | 'unavailable' | 'none';
  extraFields: Array<{ label: string; value: string }>;
}

export interface ExtractOrderCredentialsOptions {
  order: OrderRecord;
  decryptedValues?: Record<string, string>;
  decryptingKeys?: Record<string, boolean>;
  decryptErrors?: Record<string, string>;
  hasRevealHandler?: boolean;
}

export function extractOrderCredentials({
  order,
  decryptedValues = {},
  decryptingKeys = {},
  decryptErrors = {},
  hasRevealHandler = true,
}: ExtractOrderCredentialsOptions): ExtractedOrderCredentials {
  const details = order.orderDetails ?? {};
  let accountType = '';
  let accountEmail = '';
  let hasPasswordField = false;
  let passwordLabel = 'Password';
  let passwordRawValue = '';
  let passwordDisplayValue = '';
  let passwordState: ExtractedOrderCredentials['passwordState'] = 'none';
  const extraFields: Array<{ label: string; value: string }> = [];

  for (const [label, rawVal] of Object.entries(details)) {
    const val = String(rawVal ?? '').trim();

    if (ACCOUNT_TYPE_KEY_RE.test(label) && !accountType) {
      accountType = val;
      continue;
    }
    if (EMAIL_KEY_RE.test(label) && !accountEmail) {
      accountEmail = val;
      continue;
    }

    const isPurged = val === PURGED_DETAIL_PLACEHOLDER;
    const isEncrypted =
      val === ENCRYPTED_DETAIL_PLACEHOLDER ||
      (isSensitiveOrderDetailKey(label) && Boolean(order.orderDetailsEncrypted));
    const isPassword =
      PASSWORD_KEY_RE.test(label) || isSensitiveOrderDetailKey(label) || isEncrypted || isPurged;

    if (isPassword && !hasPasswordField) {
      hasPasswordField = true;
      passwordLabel = label;
      passwordRawValue = val;
      const secretKey = `${order.id}::${label}`;
      const decryptedByOrderKey =
        secretKey in decryptedValues ? decryptedValues[secretKey] : undefined;
      const decryptedByLabel =
        label in decryptedValues ? decryptedValues[label] : undefined;
      const decrypted =
        decryptedByOrderKey !== undefined ? decryptedByOrderKey : decryptedByLabel;

      if (isPurged) {
        passwordState = 'purged';
        passwordDisplayValue = '[PURGED]';
      } else if (isEncrypted) {
        if (!hasRevealHandler) {
          passwordState = 'unavailable';
          passwordDisplayValue = '[Unavailable]';
        } else if (decryptErrors[secretKey]) {
          passwordState = 'unavailable';
          passwordDisplayValue = '[Unavailable]';
        } else if (decrypted !== undefined) {
          if (String(decrypted).trim()) {
            passwordState = 'plaintext';
            passwordDisplayValue = String(decrypted);
          } else {
            passwordState = 'unavailable';
            passwordDisplayValue = '[Unavailable]';
          }
        } else if (decryptingKeys[secretKey] || Boolean(order.orderDetailsEncrypted)) {
          passwordState = 'decrypting';
          passwordDisplayValue = '';
        } else {
          passwordState = 'unavailable';
          passwordDisplayValue = '[Unavailable]';
        }
      } else if (val) {
        passwordState = 'plaintext';
        passwordDisplayValue = val;
      } else {
        passwordState = 'unavailable';
        passwordDisplayValue = '[Unavailable]';
      }
      continue;
    }

    if (val) {
      extraFields.push({ label, value: val });
    }
  }

  if (!hasPasswordField && !order.orderDetailsEncrypted && order.orderDetailsPurgedAtMs) {
    hasPasswordField = true;
    passwordState = 'purged';
    passwordDisplayValue = '[PURGED]';
  }

  const email = accountEmail || order.billingEmail || order.userEmail || '';

  return {
    accountType,
    email,
    hasPasswordField,
    passwordLabel,
    passwordRawValue,
    passwordDisplayValue,
    passwordState,
    extraFields,
  };
}

export function formatOrderCredentialsForClipboard(
  options: ExtractOrderCredentialsOptions
): string {
  const creds = extractOrderCredentials(options);
  const lines: string[] = [];

  if (creds.accountType) {
    lines.push(`Account Type: ${creds.accountType}`);
  }
  if (creds.email) {
    lines.push(`Email: ${creds.email}`);
  }
  if (creds.hasPasswordField) {
    const pwText =
      creds.passwordState === 'plaintext'
        ? creds.passwordDisplayValue
        : creds.passwordState === 'purged'
          ? '[PURGED]'
          : '[Unavailable]';
    lines.push(`Password: ${pwText}`);
  }

  return lines.join('\n');
}

export interface FormatOrderDetailsOptions {
  order: OrderRecord;
  paymentMethods?: PaymentMethodConfig[];
  /** Optional map of decrypted sensitive values returned strictly at copy time. */
  decryptedValues?: Record<string, string>;
  /** When true, emit masked bullets (or unavailableSecretText) if a sensitive value was not decrypted. */
  maskUnavailableSecrets?: boolean;
  /** Optional fallback text when a sensitive field cannot be decrypted. Defaults to '••••••••'. */
  unavailableSecretText?: string;
}

export function formatOrderDetailsForClipboard({
  order,
  paymentMethods = [],
  decryptedValues,
  maskUnavailableSecrets = true,
  unavailableSecretText = '••••••••',
}: FormatOrderDetailsOptions): string {
  const details = order.orderDetails ?? {};
  const detailEntries = Object.entries(details);

  let accountType = '';
  let accountEmail = '';
  const passwordLines: Array<{ label: string; value: string }> = [];
  const extraLines: Array<{ label: string; value: string }> = [];

  for (const [label, rawVal] of detailEntries) {
    const val = String(rawVal ?? '').trim();
    const decryptedVal = decryptedValues && label in decryptedValues
      ? String(decryptedValues[label] ?? '')
      : undefined;

    if (ACCOUNT_TYPE_KEY_RE.test(label) && !accountType) {
      accountType = val;
      continue;
    }
    if (EMAIL_KEY_RE.test(label) && !accountEmail) {
      accountEmail = val;
      continue;
    }
    if (PASSWORD_KEY_RE.test(label) || val === ENCRYPTED_DETAIL_PLACEHOLDER || isSensitiveOrderDetailKey(label)) {
      let resolvedValue = val;
      if (val === PURGED_DETAIL_PLACEHOLDER) {
        resolvedValue = '[Purged]';
      } else if (decryptedVal !== undefined) {
        resolvedValue = decryptedVal;
      } else if (val === ENCRYPTED_DETAIL_PLACEHOLDER || isSensitiveOrderDetailKey(label)) {
        resolvedValue = maskUnavailableSecrets ? unavailableSecretText : val;
      }
      passwordLines.push({ label, value: resolvedValue });
      continue;
    }
    if (val) {
      extraLines.push({ label, value: val });
    }
  }

  const effectiveEmail =
    accountEmail || order.billingEmail || order.userEmail || '';
  const playerDisplay = order.zoneId
    ? `${order.playerUid} (Zone: ${order.zoneId})`
    : order.playerUid;
  const paymentLabel = formatPaymentMethodLabel(order.paymentMethod, paymentMethods);
  const trxDisplay =
    order.paymentTxnId || order.trxId || (order.paymentMethod === 'wallet' ? 'Wallet' : 'N/A');

  const lines: string[] = [
    `Order ID: #${order.orderNumber || order.id}`,
    `Customer Name: ${order.customerName || 'N/A'}`,
    `Game & Package: ${order.productTitle} — ${order.packageLabel}`,
    `Player ID: ${playerDisplay || 'N/A'}`,
  ];

  if (accountType) {
    lines.push(`Account Type: ${accountType}`);
  }
  if (effectiveEmail) {
    lines.push(`Email: ${effectiveEmail}`);
  }
  for (const pw of passwordLines) {
    lines.push(`${pw.label}: ${pw.value}`);
  }
  for (const extra of extraLines) {
    lines.push(`${extra.label}: ${extra.value}`);
  }

  lines.push(`Amount: ${formatBdt(order.amountBdt)}`);
  lines.push(`Payment Method: ${paymentLabel}`);
  lines.push(`TrxID: ${trxDisplay}`);
  lines.push(`Status: ${order.status}`);

  return lines.join('\n');
}
