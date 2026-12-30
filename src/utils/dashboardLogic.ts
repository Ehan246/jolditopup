import type {
  DepositRecord,
  OrderRecord,
  OrderStatus,
  RefundRequest,
  WalletTransaction,
} from '../types/store';

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export function validateProfileForm(
  displayName: string,
  phone: string,
  defaultFreeFireUid: string,
  defaultPubgUid: string,
  address = ''
): ValidationResult {
  const cleanName = displayName.trim();
  if (cleanName.length < 2) {
    return { valid: false, error: 'Full name must be at least 2 characters.' };
  }
  if (cleanName.length > 80) {
    return { valid: false, error: 'Full name cannot exceed 80 characters.' };
  }

  const cleanPhone = phone.trim().replace(/[\s-]/g, '');
  if (cleanPhone.length > 0) {
    const normalized = cleanPhone.startsWith('+88')
      ? cleanPhone.slice(3)
      : cleanPhone;
    if (!/^01\d{9}$/.test(normalized)) {
      return {
        valid: false,
        error: 'Enter a valid 11-digit BD mobile number (e.g. 01712345678).',
      };
    }
  }

  const cleanAddress = address.trim();
  if (cleanAddress.length > 300) {
    return {
      valid: false,
      error: 'Address cannot exceed 300 characters.',
    };
  }

  const cleanFf = defaultFreeFireUid.trim();
  if (cleanFf.length > 0 && !/^\d{5,20}$/.test(cleanFf)) {
    return {
      valid: false,
      error: 'Free Fire UID must be 5–20 digits only.',
    };
  }

  const cleanPubg = defaultPubgUid.trim();
  if (cleanPubg.length > 0 && !/^\d{5,20}$/.test(cleanPubg)) {
    return {
      valid: false,
      error: 'PUBG Character ID must be 5–20 digits only.',
    };
  }

  return { valid: true };
}

export function validateSupportTicket(
  subject: string,
  message: string,
  orderNumber: string
): ValidationResult {
  const cleanSubject = subject.trim();
  if (cleanSubject.length < 3) {
    return {
      valid: false,
      error: 'Ticket subject must be at least 3 characters.',
    };
  }
  if (cleanSubject.length > 120) {
    return {
      valid: false,
      error: 'Ticket subject must be 120 characters or fewer.',
    };
  }

  const cleanMessage = message.trim();
  if (cleanMessage.length < 5) {
    return {
      valid: false,
      error: 'Please describe your issue (at least 5 characters).',
    };
  }
  if (cleanMessage.length > 1000) {
    return {
      valid: false,
      error: 'Message cannot exceed 1000 characters.',
    };
  }

  if (orderNumber.trim().length > 32) {
    return {
      valid: false,
      error: 'Order reference cannot exceed 32 characters.',
    };
  }

  return { valid: true };
}

export function generateTicketNumber(seed: number): string {
  const code = Math.abs(Math.floor(seed))
    .toString(36)
    .toUpperCase()
    .slice(-5)
    .padStart(5, '0');
  return `TK-${code}`;
}

export function generateRefundNumber(seed: number): string {
  const code = Math.abs(Math.floor(seed))
    .toString(36)
    .toUpperCase()
    .slice(-5)
    .padStart(5, '0');
  return `RF-${code}`;
}

export function validateRefundReason(reason: string): ValidationResult {
  const clean = reason.trim();
  if (clean.length < 3) {
    return {
      valid: false,
      error: 'Please enter a short refund reason (at least 3 characters).',
    };
  }
  if (clean.length > 500) {
    return {
      valid: false,
      error: 'Refund reason cannot exceed 500 characters.',
    };
  }
  return { valid: true };
}

/** Only paid orders can be refunded. Gateway orders also need the server's payment stamp. */
export function isRefundableOrder(order: {
  status?: unknown;
  paymentMethod?: unknown;
  paidAt?: unknown;
  paidAtMs?: number;
}): boolean {
  if (!['Paid', 'Processing', 'Completed'].includes(String(order.status))) return false;
  const isGateway = ['emonpay', 'moynapay'].includes(String(order.paymentMethod));
  return !isGateway || Boolean(order.paidAt || order.paidAtMs);
}

export function canRequestRefund(
  order: OrderRecord,
  existingRefund?: RefundRequest
): boolean {
  if (!isRefundableOrder(order)) return false;
  if (existingRefund) return false;
  return order.amountBdt > 0;
}

export function buildWalletTransactions(
  orders: OrderRecord[],
  deposits: DepositRecord[],
  refunds: RefundRequest[] = []
): WalletTransaction[] {
  const depositTxs: WalletTransaction[] = deposits.map((dep) => ({
    id: `tx_dep_${dep.id}`,
    type: 'credit',
    title: `Add Money (${dep.method.toUpperCase()})`,
    subtitle: `TrxID: ${dep.trxId}`,
    referenceNumber: dep.depositNumber,
    method: dep.method,
    amountBdt: dep.amountBdt,
    status: dep.status,
    createdAtMs: dep.createdAtMs,
  }));

  const refundTxs: WalletTransaction[] = refunds
    .filter((ref) => ref.status === 'Approved')
    .map((ref) => ({
      id: `tx_ref_${ref.id}`,
      type: 'credit',
      title: `Order Refund · ${ref.productTitle}`,
      subtitle: `Order #${ref.orderNumber}`,
      referenceNumber: ref.requestNumber,
      method: 'refund',
      amountBdt: ref.amountBdt,
      status: 'Refunded',
      createdAtMs: ref.resolvedAtMs ?? ref.createdAtMs,
    }));

  const walletOrderTxs: WalletTransaction[] = orders
    .filter((ord) => ord.paymentMethod === 'wallet')
    .map((ord) => ({
      id: `tx_ord_${ord.id}`,
      type: 'debit',
      title: `${ord.productTitle} · ${ord.packageLabel}`,
      subtitle: `Player ID: ${ord.playerUid}`,
      referenceNumber: ord.orderNumber,
      method: 'wallet',
      amountBdt: ord.amountBdt,
      status: ord.status,
      createdAtMs: ord.createdAtMs,
    }));

  return [...depositTxs, ...refundTxs, ...walletOrderTxs].sort(
    (a, b) => b.createdAtMs - a.createdAtMs
  );
}

export function filterOrdersBySearch(
  orders: OrderRecord[],
  statusFilter: 'all' | OrderStatus,
  searchQuery: string
): OrderRecord[] {
  const q = searchQuery.trim().toLowerCase();
  return orders.filter((ord) => {
    const matchesStatus = statusFilter === 'all' || ord.status === statusFilter;
    if (!matchesStatus) return false;
    if (!q) return true;
    return (
      ord.orderNumber.toLowerCase().includes(q) ||
      ord.playerUid.toLowerCase().includes(q) ||
      ord.productTitle.toLowerCase().includes(q) ||
      ord.packageLabel.toLowerCase().includes(q)
    );
  });
}

export function getDefaultUidForProduct(
  productId: string,
  defaultFreeFireUid?: string,
  defaultPubgUid?: string
): string {
  const id = productId.toLowerCase();
  if (id.includes('ff-') || id.includes('freefire') || id.includes('evo')) {
    return defaultFreeFireUid?.trim() ?? '';
  }
  if (id.includes('pubg')) {
    return defaultPubgUid?.trim() ?? '';
  }
  return '';
}
