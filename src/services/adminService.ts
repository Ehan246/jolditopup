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
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        type: data.type === 'deposit' ? 'deposit' : 'order',
        orderId: String(data.orderId ?? d.id),
        orderIds: Array.isArray(data.orderIds)
          ? data.orderIds.map((x) => String(x))
          : undefined,
        orderNumber: String(data.orderNumber ?? ''),
        userId: String(data.userId ?? ''),
        userEmail: data.userEmail ? String(data.userEmail) : undefined,
        customerName: String(data.customerName ?? ''),
        gateway: String(data.gateway ?? 'emonpay'),
        paymentMethod: (data.paymentMethod as PaymentMethodId) ?? 'emonpay',
        amountBdt: Number(data.amountBdt ?? data.amount ?? 0),
        paidAmount:
          typeof data.paidAmount === 'number' ? Number(data.paidAmount) : undefined,
        currency: data.currency ? String(data.currency) : 'BDT',
        paymentTxnId: data.paymentTxnId ? String(data.paymentTxnId) : undefined,
        status: (data.status as OrderStatus) ?? 'Pending',
        gatewayStatus: data.gatewayStatus ? String(data.gatewayStatus) : undefined,
        processed: Boolean(data.processed),
        failureReason: data.failureReason ? String(data.failureReason) : undefined,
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
  ).catch(() => null);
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
    ).catch(() => null);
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
      ).catch(() => null);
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
  try {
    const orderSnap = await getDoc(orderRef);
    const orderData = orderSnap.exists()
      ? (orderSnap.data() as Record<string, unknown>)
      : undefined;
    const matchedFeedIds = await findMatchingRecentFeedIds(orderId, orderData);

    const batch = writeBatch(db);
    batch.update(orderRef, {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });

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
        } catch {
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

    console.log('Admin updated status to:', nextStatus);
    console.log('[updateOrderStatusAdmin] Updating orders and recentFeed:', {
      orderId,
      orderNumber: orderNumber ?? null,
      nextStatus,
      ordersPath: path,
      updatedRecentFeedIds: matchedFeedIds,
      createdRecentFeedId: createdFeedId,
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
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
          console.log('[processRefundRequestAdmin] Syncing cancelled order to recentFeed:', {
            orderId: refund.orderId,
            matchedFeedIds,
          });
          await feedBatch.commit();
        }
      }
      return txResult;
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('already been processed') ||
        error.message.includes('not found'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Permanently deletes all transactional documents from Firestore collections:
 * orders, deposits, recentFeed, tickets, refundRequests, couponUsages.
 * Does NOT delete users, games/catalogProducts, siteSettings, or coupons.
 */
export async function clearTransactionalDataAdmin(
  onProgress?: (progress: ClearTransactionalDataProgress) => void
): Promise<ClearTransactionalDataSummary> {
  const collectionsToClear: { name: keyof Omit<ClearTransactionalDataSummary, 'totalDeleted'>; label: string }[] = [
    { name: 'orders', label: 'Orders' },
    { name: 'deposits', label: 'Deposits' },
    { name: 'recentFeed', label: 'Recent Feed' },
    { name: 'tickets', label: 'Support Tickets' },
    { name: 'refundRequests', label: 'Refund Requests' },
    { name: 'couponUsages', label: 'Coupon Usages' },
  ];

  const counts: Record<string, number> = {
    orders: 0,
    deposits: 0,
    recentFeed: 0,
    tickets: 0,
    refundRequests: 0,
    couponUsages: 0,
  };

  let totalDeleted = 0;

  for (let i = 0; i < collectionsToClear.length; i++) {
    const col = collectionsToClear[i];
    onProgress?.({
      collection: col.name,
      collectionIndex: i + 1,
      totalCollections: collectionsToClear.length,
      deletedSoFar: totalDeleted,
      message: `Fetching documents from ${col.label}...`,
    });

    try {
      const snap = await getDocs(collection(db, col.name));
      const docs = snap.docs;
      const CHUNK_SIZE = 400; // Firestore limit is 500 per batch
      let colDeleted = 0;

      if (docs.length === 0) {
        onProgress?.({
          collection: col.name,
          collectionIndex: i + 1,
          totalCollections: collectionsToClear.length,
          deletedSoFar: totalDeleted,
          message: `${col.label} is already empty.`,
        });
      } else {
        for (let j = 0; j < docs.length; j += CHUNK_SIZE) {
          const chunk = docs.slice(j, j + CHUNK_SIZE);
          const batch = writeBatch(db);
          for (const d of chunk) {
            batch.delete(d.ref);
          }
          await batch.commit();
          colDeleted += chunk.length;
          onProgress?.({
            collection: col.name,
            collectionIndex: i + 1,
            totalCollections: collectionsToClear.length,
            deletedSoFar: totalDeleted + colDeleted,
            message: `Deleted ${colDeleted} / ${docs.length} in ${col.label}...`,
          });
        }
      }

      counts[col.name] = colDeleted;
      totalDeleted += colDeleted;
    } catch (err) {
      console.error(`[clearTransactionalDataAdmin] Failed to clear collection ${col.name}:`, err);
      handleFirestoreError(err, OperationType.DELETE, col.name);
    }
  }

  const summary: ClearTransactionalDataSummary = {
    orders: counts.orders,
    deposits: counts.deposits,
    recentFeed: counts.recentFeed,
    tickets: counts.tickets,
    refundRequests: counts.refundRequests,
    couponUsages: counts.couponUsages,
    totalDeleted,
  };

  console.log('[clearTransactionalDataAdmin] Purge complete:', summary);
  return summary;
}

/**
 * Downloads a comprehensive JSON backup of all Firestore collections and RTDB nodes.
 */
export async function backupDatabaseJson(currentAdminUid: string): Promise<string> {
  const collectionsList = [
    'orders',
    'deposits',
    'recentFeed',
    'tickets',
    'refundRequests',
    'couponUsages',
    'coupons',
    'users',
    'catalogProducts',
    'siteSettings',
  ];

  const firestoreBackup: Record<string, Record<string, unknown>> = {};

  for (const colName of collectionsList) {
    try {
      const snap = await getDocs(collection(db, colName));
      const docsMap: Record<string, unknown> = {};
      snap.docs.forEach((d) => {
        docsMap[d.id] = d.data();
      });
      firestoreBackup[colName] = docsMap;
    } catch (err) {
      console.warn(`[backupDatabaseJson] Could not backup collection ${colName}:`, err);
      firestoreBackup[colName] = {};
    }
  }

  let rtdbBackup: Record<string, unknown> = {};
  try {
    const { get: rtdbGet, ref: rtdbRef } = await import('firebase/database');
    const { rtdb: rtdbInstance } = await import('../firebase');
    const snap = await rtdbGet(rtdbRef(rtdbInstance));
    if (snap.exists()) {
      rtdbBackup = snap.val() as Record<string, unknown>;
    }
  } catch (err) {
    console.warn('[backupDatabaseJson] Could not backup RTDB:', err);
  }

  const fullBackup = {
    version: '1.0',
    exportedAt: new Date().toISOString(),
    exportedByAdminUid: currentAdminUid,
    firestore: firestoreBackup,
    rtdb: rtdbBackup,
  };

  return JSON.stringify(fullBackup, null, 2);
}

/**
 * Performs a Full Website Reset:
 * Wipes orders, deposits, recentFeed, tickets, refundRequests, couponUsages, coupons,
 * users (except current admin UID), and catalogProducts from Firestore.
 * Wipes RTDB nodes: games, banners, settings, admins (except current admin UID).
 * Optionally re-seeds default games and settings.
 */
export async function fullWebsiteResetAdmin(
  currentAdminUid: string,
  options: { reseed: boolean },
  onProgress?: (progress: FullWebsiteResetProgress) => void
): Promise<FullWebsiteResetSummary> {
  const totalSteps = 4;
  let stepIndex = 1;

  onProgress?.({
    stepIndex,
    totalSteps,
    taskLabel: 'Clearing Firestore Collections',
    message: 'Wiping transactional and user documents from Firestore...',
  });

  const firestoreCollectionsToWipe = [
    'orders',
    'deposits',
    'recentFeed',
    'tickets',
    'refundRequests',
    'couponUsages',
    'coupons',
    'catalogProducts',
  ];

  const counts: Record<string, number> = {
    orders: 0,
    deposits: 0,
    recentFeed: 0,
    tickets: 0,
    refundRequests: 0,
    couponUsages: 0,
    coupons: 0,
    users: 0,
    catalogProducts: 0,
  };

  let totalFirestoreDeleted = 0;

  for (const colName of firestoreCollectionsToWipe) {
    try {
      const snap = await getDocs(collection(db, colName));
      const docs = snap.docs;
      const CHUNK_SIZE = 400;
      let deleted = 0;
      for (let j = 0; j < docs.length; j += CHUNK_SIZE) {
        const chunk = docs.slice(j, j + CHUNK_SIZE);
        const batch = writeBatch(db);
        for (const d of chunk) {
          batch.delete(d.ref);
        }
        await batch.commit();
        deleted += chunk.length;
      }
      counts[colName] = deleted;
      totalFirestoreDeleted += deleted;
    } catch (err) {
      console.error(`[fullWebsiteResetAdmin] Error wiping ${colName}:`, err);
    }
  }

  // Wipe users except current admin UID
  try {
    const usersSnap = await getDocs(collection(db, 'users'));
    const userDocsToDel = usersSnap.docs.filter((d) => d.id !== currentAdminUid);
    const CHUNK_SIZE = 400;
    let deletedUsers = 0;
    for (let j = 0; j < userDocsToDel.length; j += CHUNK_SIZE) {
      const chunk = userDocsToDel.slice(j, j + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const d of chunk) {
        batch.delete(d.ref);
      }
      await batch.commit();
      deletedUsers += chunk.length;
    }
    counts.users = deletedUsers;
    totalFirestoreDeleted += deletedUsers;
  } catch (err) {
    console.error('[fullWebsiteResetAdmin] Error wiping users:', err);
  }

  stepIndex = 2;
  onProgress?.({
    stepIndex,
    totalSteps,
    taskLabel: 'Clearing Realtime Database',
    message: 'Clearing RTDB nodes (games, banners, settings, admins)...',
  });

  let rtdbNodesCleared = 0;
  try {
    const { ref: rtdbRef, remove: rtdbRemove, get: rtdbGet } = await import('firebase/database');
    const { rtdb: rtdbInstance } = await import('../firebase');

    const nodesToClear = ['games', 'banners', 'settings', 'siteSettings', 'paymentChannels', 'categories'];
    for (const nodeKey of nodesToClear) {
      await rtdbRemove(rtdbRef(rtdbInstance, nodeKey)).catch(() => {});
      rtdbNodesCleared += 1;
    }

    // Admins node: preserve current admin UID
    const adminsSnap = await rtdbGet(rtdbRef(rtdbInstance, 'admins')).catch(() => null);
    if (adminsSnap && adminsSnap.exists()) {
      const adminsVal = adminsSnap.val() as Record<string, unknown>;
      if (adminsVal && typeof adminsVal === 'object') {
        const preservedAdmins: Record<string, unknown> = {};
        if (adminsVal[currentAdminUid]) {
          preservedAdmins[currentAdminUid] = adminsVal[currentAdminUid];
        } else {
          preservedAdmins[currentAdminUid] = { uid: currentAdminUid, email: 'admin', createdAt: Date.now() };
        }
        await rtdbRef(rtdbInstance, 'admins');
        const { set: rtdbSet } = await import('firebase/database');
        await rtdbSet(rtdbRef(rtdbInstance, 'admins'), preservedAdmins).catch(() => {});
      }
    }
  } catch (err) {
    console.warn('[fullWebsiteResetAdmin] RTDB clear warning:', err);
  }

  stepIndex = 3;
  if (options.reseed) {
    onProgress?.({
      stepIndex,
      totalSteps,
      taskLabel: 'Reseeding Defaults',
      message: 'Seeding default games and store settings...',
    });
    try {
      const { CATALOG_PRODUCTS, DEFAULT_CATEGORIES, HERO_SLIDES } = await import('../data/catalog');
      const { ensureRtdbGamesSeeded, saveCategoriesRtdb, saveBannersRtdb, saveGeneralSettingsRtdb } = await import('./realtimeCmsService');
      const { DEFAULT_GENERAL_SETTINGS } = await import('../utils/adminLogic');
      const { DEFAULT_SITE_SETTINGS } = await import('./realtimeCmsService');

      await ensureRtdbGamesSeeded(CATALOG_PRODUCTS, false);
      await saveCategoriesRtdb(DEFAULT_CATEGORIES).catch(() => {});
      await saveBannersRtdb(HERO_SLIDES, DEFAULT_SITE_SETTINGS).catch(() => {});
      await saveGeneralSettingsRtdb(DEFAULT_GENERAL_SETTINGS).catch(() => {});
    } catch (err) {
      console.warn('[fullWebsiteResetAdmin] Reseed warning:', err);
    }
  } else {
    onProgress?.({
      stepIndex,
      totalSteps,
      taskLabel: 'Skipping Reseed',
      message: 'Keeping site completely unseeded as requested...',
    });
  }

  stepIndex = 4;
  onProgress?.({
    stepIndex,
    totalSteps,
    taskLabel: 'Finalizing Reset',
    message: 'Reset complete.',
  });

  const summary: FullWebsiteResetSummary = {
    ordersDeleted: counts.orders,
    depositsDeleted: counts.deposits,
    recentFeedDeleted: counts.recentFeed,
    ticketsDeleted: counts.tickets,
    refundRequestsDeleted: counts.refundRequests,
    couponUsagesDeleted: counts.couponUsages,
    couponsDeleted: counts.coupons,
    usersDeleted: counts.users,
    catalogProductsDeleted: counts.catalogProducts,
    rtdbNodesCleared,
    totalFirestoreDeleted,
    reseeded: options.reseed,
  };

  console.log('[fullWebsiteResetAdmin] Reset summary:', summary);
  return summary;
}

