import { logError } from '../utils/logError';
import { isRefundableOrder } from '../utils/dashboardLogic';
import { cancelOrderWithRefund } from './cancelOrder';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AdminAuditLogAction,
  AdminAuditLogRecord,
  ClearTransactionalDataProgress,
  ClearTransactionalDataSummary,
  DepositRecord,
  DepositStatus,
  FullWebsiteResetProgress,
  FullWebsiteResetSummary,
  MfsChannel,
  OrderRecord,
  OrderStatus,
  PaymentGatewaySecrets,
  PaymentMethodId,
  PaymentTransactionRecord,
  RefundRequest,
  RefundStatus,
  SupportTicket,
  TicketCategory,
  TicketStatus,
  TopupProduct,
  UserProfile,
} from '../types/store';
import { applyWalletAdjustment } from '../utils/adminLogic';
import {
  isBrokenFeedAlias,
  maskCustomerName,
  resolveRealCustomerName,
} from '../utils/orderLogic';
import {
  isLegacyPlaceholderEmail,
  isValidRealEmail,
  resolveFirebaseUserEmail,
} from '../utils/userProfileSync';
import { tsToMillis } from './storeService';

export async function fetchAllOrdersAdmin(): Promise<OrderRecord[]> {
  const path = 'orders';
  try {
    const q = query(
      collection(db, path),
      orderBy('createdAt', 'desc'),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        orderNumber: String(data.orderNumber ?? ''),
        userId: String(data.userId ?? ''),
        userEmail: String(data.userEmail ?? data.customerEmail ?? '') || undefined,
        customerName: String(data.customerName ?? ''),
        productId: String(data.productId ?? ''),
        productTitle: String(data.productTitle ?? ''),
        packageId: String(data.packageId ?? ''),
        packageLabel: String(data.packageLabel ?? ''),
        amountBdt: Number(data.amountBdt ?? 0),
        playerUid: String(data.playerUid ?? ''),
        zoneId: String(data.zoneId ?? ''),
        paymentMethod: (data.paymentMethod as PaymentMethodId) ?? 'bkash',
        senderNumber: String(data.senderNumber ?? ''),
        trxId: String(data.trxId ?? ''),
        paymentTxnId: String(data.paymentTxnId ?? data.txnId ?? '') || undefined,
        paidAmount:
          typeof data.paidAmount === 'number' ? Number(data.paidAmount) : undefined,
        paidAtMs: data.paidAt ? tsToMillis(data.paidAt) : undefined,
        status: (data.status as OrderStatus) ?? 'Pending',
        orderDetails:
          data.orderDetails && typeof data.orderDetails === 'object'
            ? (data.orderDetails as Record<string, string>)
            : undefined,
        orderDetailsEncrypted:
          typeof data.orderDetailsEncrypted === 'string' && data.orderDetailsEncrypted
            ? data.orderDetailsEncrypted
            : undefined,
        orderDetailsPurgedAtMs: data.orderDetailsPurgedAt
          ? tsToMillis(data.orderDetailsPurgedAt)
          : undefined,
        orderDetailsPurgeNote:
          typeof data.orderDetailsPurgeNote === 'string' && data.orderDetailsPurgeNote
            ? data.orderDetailsPurgeNote
            : undefined,
        couponCode: data.couponCode ? String(data.couponCode) : undefined,
        discountBdt:
          typeof data.discountBdt === 'number'
            ? Number(data.discountBdt)
            : undefined,
        billingEmail: data.billingEmail ? String(data.billingEmail) : undefined,
        billingPhone: data.billingPhone ? String(data.billingPhone) : undefined,
        billingAddress: data.billingAddress ? String(data.billingAddress) : undefined,
        createdAtMs: tsToMillis(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPaymentTransactionsAdmin(): Promise<PaymentTransactionRecord[]> {
  const path = 'paymentTransactions';
  try {
    const q = query(
      collection(db, path),
      orderBy('createdAt', 'desc'),
      limit(200)
    );
    const snap = await getDocs(q);
    const pickNonEmpty = (...values: unknown[]): string | undefined => {
      for (const v of values) {
        const s =
          typeof v === 'string'
            ? v.trim()
            : v != null
              ? String(v).trim()
              : '';
        if (s) return s;
      }
      return undefined;
    };
    return snap.docs.map((d) => {
      const data = d.data();
      const resolvedTxnId = pickNonEmpty(
        data.txnId,
        data.paymentTxnId,
        data.gatewayTxnId
      );
      const resolvedEmail = pickNonEmpty(data.customerEmail, data.userEmail);
      const resolvedStatus = (pickNonEmpty(data.status) as OrderStatus) ?? 'Pending';
      const resolvedGatewayStatus = pickNonEmpty(data.gatewayStatus, data.status);
      return {
        id: d.id,
        type: data.type === 'deposit' ? 'deposit' : 'order',
        orderId: String(data.orderId ?? d.id),
        orderIds: Array.isArray(data.orderIds)
          ? data.orderIds.map((x) => String(x))
          : undefined,
        orderNumber: String(data.orderNumber ?? ''),
        userId: String(data.userId ?? ''),
        userEmail: resolvedEmail,
        customerEmail: resolvedEmail,
        customerName: String(data.customerName ?? ''),
        gateway: String(data.gateway ?? 'emonpay'),
        paymentMethod: (data.paymentMethod as PaymentMethodId) ?? 'emonpay',
        amountBdt: Number(data.amountBdt ?? data.amount ?? 0),
        paidAmount:
          typeof data.paidAmount === 'number' ? Number(data.paidAmount) : undefined,
        currency: data.currency ? String(data.currency) : 'BDT',
        txnId: resolvedTxnId,
        paymentTxnId: resolvedTxnId,
        status: resolvedStatus,
        gatewayStatus: resolvedGatewayStatus,
        processed: Boolean(data.processed),
        failureReason: pickNonEmpty(data.failureReason),
        createdAtMs: tsToMillis(data.createdAt),
        paidAtMs: data.paidAt ? tsToMillis(data.paidAt) : undefined,
        updatedAtMs: data.updatedAt ? tsToMillis(data.updatedAt) : undefined,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllUsersAdmin(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const q = query(
      collection(db, path),
      orderBy('createdAt', 'desc'),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid ?? d.id),
        displayName: String(data.displayName ?? 'User'),
        email: String(data.email ?? ''),
        photoURL: data.photoURL ? String(data.photoURL) : undefined,
        signInMethod:
          data.signInMethod === 'google' || data.signInMethod === 'password'
            ? data.signInMethod
            : undefined,
        phone: data.phone ? String(data.phone) : '',
        defaultFreeFireUid: data.defaultFreeFireUid
          ? String(data.defaultFreeFireUid)
          : '',
        defaultPubgUid: data.defaultPubgUid ? String(data.defaultPubgUid) : '',
        role: data.role === 'admin' ? 'admin' : 'user',
        isBanned: Boolean(data.isBanned),
        walletBalance: Number(data.walletBalance ?? 0),
        createdAtMs: tsToMillis(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fixLegacyGoogleUserEmailsAdmin(
  recoveredEmailsByUid: Record<string, string> = {}
): Promise<{
  fixedCount: number;
  updatedRecords: Array<{ uid: string; email: string }>;
}> {
  const path = 'users';
  try {
    const snap = await getDocs(query(collection(db, path), limit(500)));
    const currentUser = auth.currentUser;
    const currentUserEmail = resolveFirebaseUserEmail(currentUser);

    const updatesToApply: Array<{ uid: string; email: string }> = [];
    for (const userDoc of snap.docs) {
      const rawEmail = String(userDoc.data()?.email ?? '').trim();
      const hasLegacy = isLegacyPlaceholderEmail(rawEmail);
      const isEmpty = !isValidRealEmail(rawEmail);
      const recovered = recoveredEmailsByUid[userDoc.id];
      const selfEmail =
        currentUser && currentUser.uid === userDoc.id && currentUserEmail
          ? currentUserEmail
          : '';
      const bestEmail =
        (isValidRealEmail(selfEmail) ? selfEmail : '') ||
        (isValidRealEmail(recovered) ? String(recovered).trim() : '');

      if (hasLegacy) {
        updatesToApply.push({ uid: userDoc.id, email: bestEmail || '' });
      } else if (isEmpty && bestEmail) {
        updatesToApply.push({ uid: userDoc.id, email: bestEmail });
      }
    }

    if (updatesToApply.length === 0) {
      return { fixedCount: 0, updatedRecords: [] };
    }

    for (let i = 0; i < updatesToApply.length; i += 400) {
      const batch = writeBatch(db);
      const chunk = updatesToApply.slice(i, i + 400);
      for (const item of chunk) {
        batch.update(doc(db, 'users', item.uid), {
          email: item.email,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    return {
      fixedCount: updatesToApply.length,
      updatedRecords: updatesToApply,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchAllDepositsAdmin(): Promise<DepositRecord[]> {
  const path = 'deposits';
  try {
    const q = query(
      collection(db, path),
      orderBy('createdAt', 'desc'),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        depositNumber: String(data.depositNumber ?? ''),
        userId: String(data.userId ?? ''),
        userEmail: data.userEmail ? String(data.userEmail) : undefined,
        userName: data.userName ? String(data.userName) : undefined,
        method: (data.method as DepositRecord['method']) ?? 'bkash',
        amountBdt: Number(data.amountBdt ?? 0),
        senderNumber: String(data.senderNumber ?? ''),
        trxId: String(data.trxId ?? ''),
        status: (data.status as DepositStatus) ?? 'Pending',
        createdAtMs: tsToMillis(data.createdAt),
        updatedAtMs: data.updatedAt ? tsToMillis(data.updatedAt) : undefined,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllTicketsAdmin(): Promise<SupportTicket[]> {
  const path = 'tickets';
  try {
    const q = query(
      collection(db, path),
      orderBy('createdAt', 'desc'),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ticketNumber: String(data.ticketNumber ?? ''),
        userId: String(data.userId ?? ''),
        userName: String(data.userName ?? ''),
        userEmail: String(data.userEmail ?? ''),
        category: (data.category as TicketCategory) ?? 'Other',
        orderNumber: String(data.orderNumber ?? ''),
        subject: String(data.subject ?? ''),
        message: String(data.message ?? ''),
        status: (data.status as TicketStatus) ?? 'Open',
        adminReply: data.adminReply ? String(data.adminReply) : undefined,
        repliedAtMs: data.repliedAt ? tsToMillis(data.repliedAt) : undefined,
        createdAtMs: tsToMillis(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function findMatchingRecentFeedIds(
  orderId: string,
  orderData?: Record<string, unknown>
): Promise<string[]> {
  const matchedIds = new Set<string>();

  const directSnap = await getDoc(doc(db, 'recentFeed', `feed_${orderId}`)).catch(
    () => null
  );
  if (directSnap?.exists()) {
    matchedIds.add(directSnap.id);
  }

  const byOrderIdSnap = await getDocs(
    query(collection(db, 'recentFeed'), where('orderId', '==', orderId), limit(10))
  ).catch((err) => {
    logError('find feed entry', err);
    return null;
  });
  byOrderIdSnap?.docs.forEach((d) => matchedIds.add(d.id));

  const orderNumber =
    typeof orderData?.orderNumber === 'string' ? orderData.orderNumber.trim() : '';
  if (orderNumber) {
    const byOrderNumberSnap = await getDocs(
      query(
        collection(db, 'recentFeed'),
        where('orderNumber', '==', orderNumber),
        limit(10)
      )
    ).catch((err) => {
    logError('find feed entry', err);
    return null;
  });
    byOrderNumberSnap?.docs.forEach((d) => matchedIds.add(d.id));
  }

  // Legacy fallback for feed documents created before orderId/orderNumber were stored
  if (matchedIds.size === 0 && orderData) {
    const orderUserId = String(orderData.userId ?? '');
    const orderPkgLabel = String(orderData.packageLabel ?? '');
    const orderAmount = Number(orderData.amountBdt ?? 0);
    if (orderUserId) {
      const recentSnap = await getDocs(
        query(collection(db, 'recentFeed'), orderBy('createdAt', 'desc'), limit(30))
      ).catch((err) => {
    logError('find feed entry', err);
    return null;
  });
      const legacyMatch = recentSnap?.docs.find((d) => {
        const fd = d.data();
        return (
          !fd.orderId &&
          String(fd.userId ?? '') === orderUserId &&
          String(fd.packageLabel ?? '') === orderPkgLabel &&
          Number(fd.amountBdt ?? 0) === orderAmount
        );
      });
      if (legacyMatch) {
        matchedIds.add(legacyMatch.id);
      }
    }
  }

  return Array.from(matchedIds);
}

export async function updateOrderStatusAdmin(
  orderId: string,
  nextStatus: OrderStatus
): Promise<void> {
  const path = `orders/${orderId}`;
  const orderRef = doc(db, 'orders', orderId);
  // Refunds wallet money and releases the coupon atomically; errors go straight to the admin
  if (nextStatus === 'Cancelled') await cancelOrderWithRefund(orderId);
  else if ((await getDoc(orderRef)).data()?.walletRefundedAt) {
    throw new Error('This order was refunded and cannot be reopened.');
  }

  try {
    const orderSnap = await getDoc(orderRef);
    const orderData = orderSnap.exists()
      ? (orderSnap.data() as Record<string, unknown>)
      : undefined;
    const matchedFeedIds = await findMatchingRecentFeedIds(orderId, orderData);

    const batch = writeBatch(db);
    const orderUpdatePayload: Record<string, unknown> = {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    };

    batch.update(orderRef, orderUpdatePayload);

    // Keep paymentTransactions/{orderId}.status in sync when an EmonPay transaction doc exists
    let syncedPaymentTxn = false;
    try {
      const paymentTxnRef = doc(db, 'paymentTransactions', orderId);
      const paymentTxnSnap = await getDoc(paymentTxnRef);
      if (paymentTxnSnap.exists()) {
        batch.update(paymentTxnRef, {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
        syncedPaymentTxn = true;
      }
    } catch (err) {
      logError('sync payment transaction', err);
      // Non-fatal: order & recentFeed still update
    }

    const orderNumber =
      typeof orderData?.orderNumber === 'string'
        ? orderData.orderNumber.slice(0, 32)
        : undefined;

    const resolvedOrderCustomerName = resolveRealCustomerName(
      typeof orderData?.customerName === 'string' ? orderData.customerName : ''
    );
    const canRepairAlias = resolvedOrderCustomerName !== 'Customer';

    for (const feedId of matchedFeedIds) {
      const feedRef = doc(db, 'recentFeed', feedId);
      const feedUpdate: Record<string, unknown> = {
        status: nextStatus,
        orderId,
        updatedAt: serverTimestamp(),
      };
      if (orderNumber) {
        feedUpdate.orderNumber = orderNumber;
      }
      if (canRepairAlias) {
        try {
          const feedSnap = await getDoc(feedRef);
          if (feedSnap.exists()) {
            const currentAlias = String(feedSnap.data()?.customerAlias ?? '');
            if (isBrokenFeedAlias(currentAlias)) {
              feedUpdate.customerAlias = maskCustomerName(resolvedOrderCustomerName).slice(0, 40);
            }
          }
        } catch (err) {
          logError('read feed entry', err);
          // Non-fatal: continue updating status
        }
      }
      batch.update(feedRef, feedUpdate);
    }

    let createdFeedId: string | null = null;
    if (matchedFeedIds.length === 0 && orderData) {
      const orderUserId = String(orderData.userId ?? '').trim();
      if (orderUserId) {
        createdFeedId = `feed_${orderId}`;
        batch.set(doc(db, 'recentFeed', createdFeedId), {
          orderId,
          ...(orderNumber && orderNumber.length >= 5 ? { orderNumber } : {}),
          userId: orderUserId,
          customerAlias: maskCustomerName(resolvedOrderCustomerName).slice(0, 40),
          productTitle: (
            String(orderData.productTitle ?? '').trim() || 'Top-Up Service'
          ).slice(0, 100),
          packageLabel: (
            String(orderData.packageLabel ?? '').trim() || 'Package'
          ).slice(0, 100),
          amountBdt: Math.min(200000, Math.max(1, Number(orderData.amountBdt ?? 1))),
          status: nextStatus,
          createdAt: orderData.createdAt ?? serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    if ((import.meta as { env?: { DEV?: boolean } }).env?.DEV) {
      console.log('[updateOrderStatusAdmin] Updating orders and recentFeed:', {
        orderId,
        orderNumber: orderNumber ?? null,
        nextStatus,
        ordersPath: path,
        updatedRecentFeedIds: matchedFeedIds,
        createdRecentFeedId: createdFeedId,
        syncedPaymentTxn,
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function revealOrderCredentialAdmin(
  orderId: string,
  fieldLabel: string,
  action: 'reveal' | 'copy' = 'reveal'
): Promise<{ value: string; auditLogId?: string }> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Admin authentication required.');
  }
  const idToken = await user.getIdToken();
  const res = await fetch('/api/orders/reveal-field', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ orderId, fieldLabel, action }),
  });
  const body = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    value?: string;
    auditLogId?: string;
    error?: string;
  };
  if (!res.ok || typeof body.value !== 'string') {
    throw new Error(body.error || 'Unable to reveal credential.');
  }
  return { value: body.value, auditLogId: body.auditLogId };
}

export async function decryptAllOrderCredentialsForCopyAdmin(
  orderId: string
): Promise<{ values: Record<string, string>; auditLogId?: string }> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Admin authentication required.');
  }
  const idToken = await user.getIdToken();
  const res = await fetch('/api/orders/reveal-field', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ orderId, action: 'copy_order_details' }),
  });
  const body = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    values?: Record<string, string>;
    auditLogId?: string;
    error?: string;
  };
  if (!res.ok || !body.values || typeof body.values !== 'object') {
    throw new Error(body.error || 'Unable to decrypt credentials for order copy.');
  }
  return { values: body.values, auditLogId: body.auditLogId };
}

export async function logAdminAuditActionAdmin(input: {
  action: AdminAuditLogAction;
  orderId: string;
  orderNumber: string;
  fieldLabel: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const logId = `aud_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  const path = `adminAuditLogs/${logId}`;
  try {
    await setDoc(doc(db, 'adminAuditLogs', logId), {
      adminUid: user.uid,
      adminEmail: String(user.email || '').slice(0, 120),
      action: input.action,
      orderId: String(input.orderId || 'unknown').slice(0, 128),
      orderNumber: String(input.orderNumber || '').slice(0, 40),
      fieldLabel: String(input.fieldLabel || '').slice(0, 80),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchAdminAuditLogsAdmin(
  maxResults = 150
): Promise<AdminAuditLogRecord[]> {
  const path = 'adminAuditLogs';
  try {
    const q = query(
      collection(db, path),
      orderBy('createdAt', 'desc'),
      limit(Math.max(10, Math.min(300, maxResults)))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        adminUid: String(data.adminUid ?? ''),
        adminEmail: String(data.adminEmail ?? ''),
        action: (data.action as AdminAuditLogAction) ?? 'REVEAL_ORDER_CREDENTIAL',
        orderId: String(data.orderId ?? ''),
        orderNumber: String(data.orderNumber ?? ''),
        fieldLabel: String(data.fieldLabel ?? ''),
        createdAtMs: tsToMillis(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function backfillRecentFeedCustomerAliasesAdmin(): Promise<{
  scannedCount: number;
  brokenCount: number;
  fixedCount: number;
}> {
  const path = 'recentFeed';
  try {
    const feedSnap = await getDocs(
      query(collection(db, path), orderBy('createdAt', 'desc'), limit(200))
    );
    const candidates = feedSnap.docs.filter((d) =>
      isBrokenFeedAlias(String(d.data()?.customerAlias ?? ''))
    );
    if (candidates.length === 0) {
      return { scannedCount: feedSnap.size, brokenCount: 0, fixedCount: 0 };
    }

    const userNameCache = new Map<string, string>();
    const updates: Array<{ feedId: string; customerAlias: string }> = [];

    for (const feedDoc of candidates) {
      const data = feedDoc.data();
      const currentAlias = String(data.customerAlias ?? '').trim();
      const orderId = typeof data.orderId === 'string' ? data.orderId.trim() : '';
      const userId = typeof data.userId === 'string' ? data.userId.trim() : '';

      let orderName = '';
      if (orderId) {
        try {
          const orderSnap = await getDoc(doc(db, 'orders', orderId));
          if (orderSnap.exists()) {
            orderName = String(orderSnap.data()?.customerName ?? '');
          }
        } catch {
          // Ignore missing or unreadable order doc
        }
      }

      let profileName = '';
      if (resolveRealCustomerName(orderName) === 'Customer' && userId) {
        if (userNameCache.has(userId)) {
          profileName = userNameCache.get(userId) ?? '';
        } else {
          try {
            const userSnap = await getDoc(doc(db, 'users', userId));
            profileName = userSnap.exists()
              ? String(userSnap.data()?.displayName ?? '')
              : '';
          } catch {
            profileName = '';
          }
          userNameCache.set(userId, profileName);
        }
      }

      const resolved = resolveRealCustomerName(orderName, profileName);
      if (resolved === 'Customer') continue;

      const nextAlias = maskCustomerName(resolved).slice(0, 40);
      if (!nextAlias || nextAlias === currentAlias || isBrokenFeedAlias(nextAlias)) {
        continue;
      }
      updates.push({ feedId: feedDoc.id, customerAlias: nextAlias });
    }

    for (let i = 0; i < updates.length; i += 400) {
      const batch = writeBatch(db);
      const chunk = updates.slice(i, i + 400);
      for (const item of chunk) {
        batch.update(doc(db, 'recentFeed', item.feedId), {
          customerAlias: item.customerAlias,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    return {
      scannedCount: feedSnap.size,
      brokenCount: candidates.length,
      fixedCount: updates.length,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adjustUserWalletAdmin(
  uid: string,
  mode: 'add' | 'subtract',
  amount: number
): Promise<number> {
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists()) {
        throw new Error('User record not found.');
      }
      const current = Number(snap.data()?.walletBalance ?? 0);
      if (mode === 'subtract' && amount > current) {
        throw new Error(`Insufficient balance (৳${current}) to subtract ৳${amount}.`);
      }
      const next = applyWalletAdjustment(current, mode, amount);
      tx.update(userRef, {
        walletBalance: next,
        updatedAt: serverTimestamp(),
      });
      return next;
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('Insufficient balance')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleUserBanAdmin(
  uid: string,
  isBanned: boolean
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      isBanned,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function verifyDepositAdmin(
  deposit: DepositRecord,
  nextStatus: 'Completed' | 'Rejected'
): Promise<{ nextBalance?: number }> {
  const path = `deposits/${deposit.id}`;
  const depRef = doc(db, 'deposits', deposit.id);
  const userRef = doc(db, 'users', deposit.userId);

  try {
    return await runTransaction(db, async (tx) => {
      const depSnap = await tx.get(depRef);
      const userSnap = await tx.get(userRef);
      const currentStatus = (depSnap.data()?.status as DepositStatus) ?? deposit.status;
      const currentBal = Number(userSnap.data()?.walletBalance ?? 0);
      let nextBal = currentBal;

      if (nextStatus === 'Completed' && currentStatus !== 'Completed' && userSnap.exists()) {
        nextBal = Math.min(500000, currentBal + deposit.amountBdt);
        tx.update(userRef, {
          walletBalance: nextBal,
          updatedAt: serverTimestamp(),
        });
      } else if (
        nextStatus === 'Rejected' &&
        currentStatus === 'Completed' &&
        userSnap.exists()
      ) {
        nextBal = Math.max(0, currentBal - deposit.amountBdt);
        tx.update(userRef, {
          walletBalance: nextBal,
          updatedAt: serverTimestamp(),
        });
      }

      tx.update(depRef, {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      return { nextBalance: userSnap.exists() ? nextBal : undefined };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function toFirestoreCatalogPayload(product: TopupProduct, sortOrder: number) {
  return {
    id: product.id.slice(0, 64),
    slug: product.slug.slice(0, 80),
    title: product.title.slice(0, 100),
    subtitle: (product.subtitle ?? '').slice(0, 200),
    category: product.category,
    categoryLabel: product.categoryLabel.slice(0, 60),
    deliverySpeed: product.deliverySpeed.slice(0, 60),
    inputKind: product.inputKind,
    inputLabel: product.inputLabel.slice(0, 80),
    inputPlaceholder: (product.inputPlaceholder ?? '').slice(0, 100),
    secondaryInputLabel: (product.secondaryInputLabel ?? '').slice(0, 80),
    secondaryInputPlaceholder: (product.secondaryInputPlaceholder ?? '').slice(0, 100),
    inputFields: (product.inputFields ?? []).map((f) => ({
      id: f.id.slice(0, 64),
      label: f.label.slice(0, 100),
      type: f.type,
      required: Boolean(f.required),
      optionsString: (f.optionsString ?? '').slice(0, 300),
    })),
    accountOptions: product.accountOptions
      ? {
          enabled: Boolean(product.accountOptions.enabled),
          groupLabel: (product.accountOptions.groupLabel ?? 'Select Account Type').slice(0, 80),
          choices: (product.accountOptions.choices ?? []).slice(0, 10).map((c) => ({
            id: c.id.slice(0, 64),
            label: c.label.slice(0, 100),
            fields: (c.fields ?? []).slice(0, 10).map((sf) => ({
              id: sf.id.slice(0, 64),
              label: sf.label.slice(0, 100),
              type: sf.type,
              required: Boolean(sf.required),
            })),
          })),
        }
      : null,
    imageUrl: (product.imageUrl ?? '').slice(0, 500),
    accentFrom: product.accentFrom.slice(0, 24),
    accentTo: product.accentTo.slice(0, 24),
    iconKey: product.iconKey,
    isActive: product.isActive !== false,
    instructions: (product.instructions ?? []).slice(0, 10),
    packages: product.packages.slice(0, 30).map((pkg) => ({
      id: pkg.id.slice(0, 64),
      label: pkg.label.slice(0, 100),
      priceBdt: Number(pkg.priceBdt),
      unitAmount: (pkg.unitAmount ?? '').slice(0, 60),
      popular: Boolean(pkg.popular),
      isActive: pkg.isActive !== false,
      inStock: pkg.inStock !== false,
      imageUrl: (pkg.imageUrl ?? '').slice(0, 500),
    })),
    sortOrder,
    updatedAt: serverTimestamp(),
  };
}

export async function ensureCloudCatalogSeeded(
  allProducts: TopupProduct[],
  alreadyCloudBacked: boolean
): Promise<void> {
  if (alreadyCloudBacked) return;
  try {
    const batch = writeBatch(db);
    allProducts.forEach((prod, index) => {
      batch.set(
        doc(db, 'catalogProducts', prod.id),
        toFirestoreCatalogPayload(prod, prod.sortOrder ?? index)
      );
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'catalogProducts');
  }
}

export async function saveCatalogProductAdmin(
  product: TopupProduct,
  allProducts: TopupProduct[],
  alreadyCloudBacked: boolean
): Promise<void> {
  await ensureCloudCatalogSeeded(allProducts, alreadyCloudBacked);
  const path = `catalogProducts/${product.id}`;
  try {
    await setDoc(
      doc(db, 'catalogProducts', product.id),
      toFirestoreCatalogPayload(product, product.sortOrder ?? allProducts.length)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCatalogProductAdmin(
  productId: string,
  allProducts: TopupProduct[],
  alreadyCloudBacked: boolean
): Promise<void> {
  await ensureCloudCatalogSeeded(allProducts, alreadyCloudBacked);
  const path = `catalogProducts/${productId}`;
  try {
    await deleteDoc(doc(db, 'catalogProducts', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function savePaymentChannelsAdmin(
  channels: MfsChannel[]
): Promise<void> {
  const path = 'siteSettings/paymentChannels';
  try {
    await setDoc(doc(db, 'siteSettings', 'paymentChannels'), {
      channels: channels.slice(0, 6).map((ch) => ({
        id: ch.id,
        name: ch.name.slice(0, 40),
        accountType: ch.accountType.slice(0, 60),
        merchantNumber: ch.merchantNumber.slice(0, 24),
        colorClass: ch.colorClass.slice(0, 40),
        badgeText: ch.badgeText.slice(0, 6),
        isActive: ch.isActive !== false,
      })),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchPaymentGatewaySecretsAdmin(): Promise<PaymentGatewaySecrets> {
  const path = 'adminSecrets/paymentGateways';
  try {
    const snap = await getDoc(doc(db, 'adminSecrets', 'paymentGateways'));
    if (!snap.exists()) {
      return {
        sslcommerzStorePassword: '',
        bkashAppKey: '',
        bkashAppSecret: '',
        nagadPublicKey: '',
        nagadPrivateKey: '',
      };
    }
    const data = snap.data();
    return {
      sslcommerzStorePassword: String(data.sslcommerzStorePassword ?? ''),
      bkashAppKey: String(data.bkashAppKey ?? ''),
      bkashAppSecret: String(data.bkashAppSecret ?? ''),
      nagadPublicKey: String(data.nagadPublicKey ?? ''),
      nagadPrivateKey: String(data.nagadPrivateKey ?? ''),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function savePaymentGatewaySecretsAdmin(
  secrets: PaymentGatewaySecrets
): Promise<void> {
  const path = 'adminSecrets/paymentGateways';
  try {
    await setDoc(doc(db, 'adminSecrets', 'paymentGateways'), {
      sslcommerzStorePassword: secrets.sslcommerzStorePassword.trim().slice(0, 200),
      bkashAppKey: secrets.bkashAppKey.trim().slice(0, 200),
      bkashAppSecret: secrets.bkashAppSecret.trim().slice(0, 200),
      nagadPublicKey: secrets.nagadPublicKey.trim().slice(0, 500),
      nagadPrivateKey: secrets.nagadPrivateKey.trim().slice(0, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function replyToTicketAdmin(
  ticketId: string,
  status: TicketStatus,
  adminReply: string
): Promise<void> {
  const path = `tickets/${ticketId}`;
  try {
    await updateDoc(doc(db, 'tickets', ticketId), {
      status,
      adminReply: adminReply.trim().slice(0, 1000),
      repliedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchAllRefundRequestsAdmin(): Promise<RefundRequest[]> {
  const path = 'refundRequests';
  try {
    const q = query(
      collection(db, path),
      orderBy('createdAt', 'desc'),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        requestNumber: String(data.requestNumber ?? ''),
        orderId: String(data.orderId ?? ''),
        orderNumber: String(data.orderNumber ?? ''),
        userId: String(data.userId ?? ''),
        userEmail: data.userEmail ? String(data.userEmail) : undefined,
        customerName: String(data.customerName ?? ''),
        productTitle: String(data.productTitle ?? ''),
        packageLabel: String(data.packageLabel ?? ''),
        amountBdt: Number(data.amountBdt ?? 0),
        reason: String(data.reason ?? ''),
        status: (data.status as RefundStatus) ?? 'Pending',
        adminNote: data.adminNote ? String(data.adminNote) : undefined,
        resolvedAtMs: data.resolvedAt ? tsToMillis(data.resolvedAt) : undefined,
        createdAtMs: tsToMillis(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function processRefundRequestAdmin(
  refund: RefundRequest,
  nextStatus: 'Approved' | 'Rejected',
  adminNote = ''
): Promise<{ nextBalance?: number; orderUpdated: boolean }> {
  const path = `refundRequests/${refund.id}`;
  const refundRef = doc(db, 'refundRequests', refund.id);
  const userRef = doc(db, 'users', refund.userId);
  const orderRef = doc(db, 'orders', refund.orderId);
  const cleanNote = adminNote.trim().slice(0, 500);

  try {
    return await runTransaction(db, async (tx) => {
      const refundSnap = await tx.get(refundRef);
      const userSnap = await tx.get(userRef);
      const orderSnap = await tx.get(orderRef);

      if (!refundSnap.exists()) {
        throw new Error('Refund request record not found.');
      }

      const currentStatus = refundSnap.data()?.status as RefundStatus | undefined;
      if (currentStatus !== 'Pending') {
        throw new Error('This refund request has already been processed.');
      }

      let nextBal: number | undefined;
      let orderUpdated = false;

      if (nextStatus === 'Approved') {
        const order = orderSnap.data();
        if (!order || order.userId !== refund.userId || !isRefundableOrder(order)) {
          throw new Error('Refund not approved: this order is not paid. Reject the request instead.');
        }
        if (!(refund.amountBdt > 0) || refund.amountBdt > Number(order.amountBdt)) {
          throw new Error('Refund not approved: the amount does not match the order.');
        }
        if (userSnap.exists()) {
          const currentBal = Number(userSnap.data()?.walletBalance ?? 0);
          nextBal = Math.min(500000, currentBal + refund.amountBdt);
          tx.update(userRef, {
            walletBalance: nextBal,
            updatedAt: serverTimestamp(),
          });
        }
        if (orderSnap.exists() && orderSnap.data()?.status !== 'Cancelled') {
          tx.update(orderRef, {
            status: 'Cancelled',
            walletRefundedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          orderUpdated = true;
        }
      }

      const refundUpdate: Record<string, unknown> = {
        status: nextStatus,
        resolvedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (cleanNote) {
        refundUpdate.adminNote = cleanNote;
      }

      tx.update(refundRef, refundUpdate);
      return { nextBalance: nextBal, orderUpdated };
    }).then(async (txResult) => {
      if (txResult.orderUpdated) {
        const matchedFeedIds = await findMatchingRecentFeedIds(refund.orderId, {
          orderNumber: refund.orderNumber,
          userId: refund.userId,
          packageLabel: refund.packageLabel,
          amountBdt: refund.amountBdt,
        });
        if (matchedFeedIds.length > 0) {
          const feedBatch = writeBatch(db);
          matchedFeedIds.forEach((feedId) => {
            feedBatch.update(doc(db, 'recentFeed', feedId), {
              status: 'Cancelled',
              orderId: refund.orderId,
              orderNumber: refund.orderNumber,
              updatedAt: serverTimestamp(),
            });
          });
          if ((import.meta as { env?: { DEV?: boolean } }).env?.DEV) {
            console.log('[processRefundRequestAdmin] Syncing cancelled order to recentFeed:', {
              orderId: refund.orderId,
              matchedFeedIds,
            });
          }
          await feedBatch.commit();
        }
      }
      return txResult;
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('already been processed') ||
        error.message.includes('Refund not approved') ||
        error.message.includes('not found'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

async function callPrivilegedAdminEndpoint<TResponse>(
  endpoint: string,
  payload: Record<string, unknown>
): Promise<TResponse> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Admin session expired. Please sign in again.');
  }

  const idToken = await currentUser.getIdToken();
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(payload),
  });

  const data = (await res.json().catch(() => null)) as
    | ({ ok?: boolean; error?: string } & TResponse)
    | null;

  if (!res.ok || !data) {
    throw new Error(
      data?.error || `Server request to ${endpoint} failed (HTTP ${res.status}).`
    );
  }

  return data;
}

/**
 * Permanently deletes all transactional documents via the privileged Admin SDK server endpoint:
 * orders, deposits, recentFeed, tickets, refundRequests, couponUsages, paymentTransactions,
 * paymentWebhooks, counters, and carts.
 * Preserves users, catalogProducts, siteSettings, coupons, and RTDB CMS settings.
 */
export async function clearTransactionalDataAdmin(
  onProgress?: (progress: ClearTransactionalDataProgress) => void,
  confirmation = 'DELETE'
): Promise<ClearTransactionalDataSummary> {
  onProgress?.({
    collection: 'server',
    collectionIndex: 1,
    totalCollections: 2,
    deletedSoFar: 0,
    message: 'Purging transactional collections on server...',
  });

  const result = await callPrivilegedAdminEndpoint<{
    summary: ClearTransactionalDataSummary;
  }>('/api/admin/purge-transactional', {
    confirmation,
  });

  if (!result.summary) {
    throw new Error('Server did not return a purge summary.');
  }

  onProgress?.({
    collection: 'complete',
    collectionIndex: 2,
    totalCollections: 2,
    deletedSoFar: result.summary.totalDeleted,
    message: `Purge complete (${result.summary.totalDeleted} documents deleted).`,
  });

  return result.summary;
}

/**
 * Downloads a comprehensive JSON backup of all Firestore collections (including paymentTransactions,
 * paymentWebhooks, counters, carts, admins, adminAuditLogs) and RTDB nodes via the server endpoint.
 * Throws visibly on any read failure so incomplete backups are never silently exported.
 */
export async function backupDatabaseJson(currentAdminUid: string): Promise<string> {
  const result = await callPrivilegedAdminEndpoint<{
    backup: Record<string, unknown>;
  }>('/api/admin/backup', {
    requestedByAdminUid: currentAdminUid,
  });

  if (!result.backup) {
    throw new Error('Server returned an empty backup payload.');
  }

  return JSON.stringify(result.backup, null, 2);
}

/**
 * Performs a Full Website Reset via the privileged server endpoint:
 * Wipes all transactional and catalog/user Firestore collections (preserving current admin UID),
 * clears RTDB nodes (games, banners, settings), preserves RTDB admins/{uid}: true boolean access,
 * and optionally re-seeds complete default games and settings.
 */
export async function fullWebsiteResetAdmin(
  currentAdminUid: string,
  options: { reseed: boolean },
  onProgress?: (progress: FullWebsiteResetProgress) => void,
  confirmation = 'RESET WEBSITE'
): Promise<FullWebsiteResetSummary> {
  onProgress?.({
    stepIndex: 1,
    totalSteps: 2,
    taskLabel: 'Executing Server Reset',
    message: options.reseed
      ? 'Wiping Firestore & RTDB and reseeding default storefront data...'
      : 'Wiping Firestore & RTDB without reseeding...',
  });

  const result = await callPrivilegedAdminEndpoint<{
    summary: FullWebsiteResetSummary;
  }>('/api/admin/full-reset', {
    requestedByAdminUid: currentAdminUid,
    reseed: Boolean(options.reseed),
    confirmation,
  });

  if (!result.summary) {
    throw new Error('Server did not return a full reset summary.');
  }

  onProgress?.({
    stepIndex: 2,
    totalSteps: 2,
    taskLabel: 'Finalizing Reset',
    message: 'Full website reset complete.',
  });

  return result.summary;
}

