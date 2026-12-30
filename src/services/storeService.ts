import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { updateProfile, type User } from 'firebase/auth';
import { get, ref } from 'firebase/database';
import { auth, db, handleFirestoreError, OperationType, rtdb } from '../firebase';
import type {
  CartItem,
  CartState,
  CustomFieldType,
  DepositRecord,
  FeedItem,
  MfsChannel,
  OrderRecord,
  PaymentMethodId,
  RefundRequest,
  RefundStatus,
  SignInMethod,
  SupportTicket,
  TicketCategory,
  TopupProduct,
  UserProfile,
} from '../types/store';
import {
  clampQuantity,
  normalizeCouponCode,
  REDACTED_CART_PLACEHOLDER,
  redactOrderDetails,
  sanitizeCartItem,
  sanitizeCartState,
} from '../utils/cartLogic';
import {
  isRealtimeAdminSnapshotTrue,
  normalizeAccountOptionsGroup,
  normalizeCustomInputFields,
} from '../utils/adminLogic';
import {
  resolveRealCustomerName,
  selectLatestFeedItems,
} from '../utils/orderLogic';
import {
  generateRefundNumber,
  generateTicketNumber,
  validateRefundReason,
} from '../utils/dashboardLogic';
import {
  buildExistingUserProfileSyncPatch,
  buildNewUserProfileFields,
  resolveFirebaseUserEmail,
} from '../utils/userProfileSync';

export function tsToMillis(val: unknown): number {
  if (val && typeof val === 'object' && 'toMillis' in val) {
    return (val as Timestamp).toMillis();
  }
  return Date.now();
}

export function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

export function getEmptyUserProfile(): UserProfile {
  return {
    uid: '',
    displayName: '',
    email: '',
    phone: '',
    address: '',
    defaultFreeFireUid: '',
    defaultPubgUid: '',
    role: 'user',
    isBanned: false,
    walletBalance: 0,
  };
}

/**
 * Read-only check against Firebase Realtime Database at `admins/{uid}`.
 * Grants admin access exclusively when the value strictly equals boolean `true`.
 * Frontend code never writes to the `admins` node.
 */
export async function fetchRealtimeAdminStatus(
  uid: string
): Promise<boolean> {
  const trimmedUid = uid.trim();
  if (!trimmedUid) return false;
  try {
    const snapshot = await get(ref(rtdb, `admins/${trimmedUid}`));
    if (!snapshot.exists()) {
      return false;
    }
    return isRealtimeAdminSnapshotTrue(snapshot.val());
  } catch {
    return false;
  }
}

export async function ensureUserProfile(
  user: User,
  preferredName?: string,
  options?: {
    preferAuthProfile?: boolean;
    defaultDisplayName?: string;
    explicitEmail?: string | null;
    explicitPhotoURL?: string | null;
    signInMethod?: SignInMethod;
  }
): Promise<UserProfile> {
  const userRef = doc(db, 'users', user.uid);
  const path = `users/${user.uid}`;
  const currentUserEmail = auth.currentUser?.email;
  let tokenClaimEmail: string | undefined;
  if (
    !resolveFirebaseUserEmail(
      user,
      currentUserEmail,
      options?.explicitEmail
    ) &&
    typeof user.getIdTokenResult === 'function'
  ) {
    try {
      const tokenResult = await user.getIdTokenResult();
      if (typeof tokenResult?.claims?.email === 'string') {
        tokenClaimEmail = tokenResult.claims.email;
      }
    } catch {
      // Ignore token claim lookup errors
    }
  }
  const effectiveExplicitEmail = options?.explicitEmail || tokenClaimEmail;

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const data = snap.data();
      const sync = buildExistingUserProfileSyncPatch(data, user, {
        currentUserEmail,
        explicitEmail: effectiveExplicitEmail,
        explicitPhotoURL: options?.explicitPhotoURL,
        preferredName,
        preferAuthProfile: options?.preferAuthProfile,
        defaultDisplayName: options?.defaultDisplayName,
        signInMethod: options?.signInMethod,
      });

      if (sync.hasChanges && !data.isBanned) {
        await updateDoc(userRef, {
          ...sync.patch,
          updatedAt: serverTimestamp(),
        });
      }

      return {
        uid: String(data.uid ?? user.uid),
        displayName: sync.merged.displayName,
        email: sync.merged.email,
        photoURL: sync.merged.photoURL || undefined,
        signInMethod: sync.merged.signInMethod,
        phone: data.phone ? String(data.phone) : '',
        address: data.address ? String(data.address) : '',
        defaultFreeFireUid: data.defaultFreeFireUid
          ? String(data.defaultFreeFireUid)
          : '',
        defaultPubgUid: data.defaultPubgUid ? String(data.defaultPubgUid) : '',
        role: data.role === 'admin' ? 'admin' : 'user',
        isBanned: Boolean(data.isBanned),
        walletBalance: sync.merged.walletBalance,
        createdAtMs: tsToMillis(data.createdAt),
      };
    }

    const newFields = buildNewUserProfileFields(user, {
      currentUserEmail,
      explicitEmail: effectiveExplicitEmail,
      explicitPhotoURL: options?.explicitPhotoURL,
      preferredName,
      defaultDisplayName: options?.defaultDisplayName,
      signInMethod: options?.signInMethod,
    });

    await setDoc(userRef, {
      uid: newFields.uid,
      displayName: newFields.displayName,
      email: newFields.email || '',
      photoURL: newFields.photoURL,
      ...(newFields.signInMethod ? { signInMethod: newFields.signInMethod } : {}),
      phone: '',
      address: '',
      defaultFreeFireUid: '',
      defaultPubgUid: '',
      role: 'user',
      isBanned: false,
      walletBalance: newFields.walletBalance,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      uid: newFields.uid,
      displayName: newFields.displayName,
      email: newFields.email,
      photoURL: newFields.photoURL || undefined,
      signInMethod: newFields.signInMethod,
      phone: '',
      address: '',
      defaultFreeFireUid: '',
      defaultPubgUid: '',
      role: 'user',
      isBanned: false,
      walletBalance: newFields.walletBalance,
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfileDetails(
  user: User | null,
  updates: {
    displayName: string;
    phone: string;
    address?: string;
    defaultFreeFireUid: string;
    defaultPubgUid: string;
  },
  currentWalletBalance: number,
  currentRole: UserProfile['role'] = 'user',
  currentBanned = false
): Promise<UserProfile> {
  const displayName = updates.displayName.trim().slice(0, 80);
  const phone = updates.phone.trim().slice(0, 20);
  const address =
    updates.address !== undefined ? updates.address.trim().slice(0, 300) : undefined;
  const defaultFreeFireUid = updates.defaultFreeFireUid.trim().slice(0, 32);
  const defaultPubgUid = updates.defaultPubgUid.trim().slice(0, 32);

  if (!user) {
    throw new Error('Authentication required. Please sign in to update your profile.');
  }

  const userRef = doc(db, 'users', user.uid);
  const path = `users/${user.uid}`;
  try {
    if (displayName && user.displayName !== displayName) {
      await updateProfile(user, { displayName });
    }
    const payload: Record<string, unknown> = {
      displayName,
      phone,
      defaultFreeFireUid,
      defaultPubgUid,
      updatedAt: serverTimestamp(),
    };
    if (address !== undefined) {
      payload.address = address;
    }
    await updateDoc(userRef, payload);

    return {
      uid: user.uid,
      displayName,
      email: resolveFirebaseUserEmail(user, auth.currentUser?.email),
      photoURL: user.photoURL ?? undefined,
      phone,
      ...(address !== undefined ? { address } : {}),
      defaultFreeFireUid,
      defaultPubgUid,
      role: currentRole,
      isBanned: currentBanned,
      walletBalance: currentWalletBalance,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchStoreCatalog(): Promise<{
  products: TopupProduct[];
  isCloudBacked: boolean;
  error?: string;
}> {
  try {
    const q = query(collection(db, 'catalogProducts'), limit(120));
    const snap = await getDocs(q);
    if (snap.empty) {
      return {
        products: [],
        isCloudBacked: false,
      };
    }

    const items: TopupProduct[] = snap.docs
      .map((d) => {
        const data = d.data();
        const rawPkgs = Array.isArray(data.packages) ? data.packages : [];
        return {
          id: String(data.id ?? d.id),
          slug: String(data.slug ?? d.id),
          title: String(data.title ?? 'Top-Up Service'),
          subtitle: String(data.subtitle ?? ''),
          category: (data.category as TopupProduct['category']) ?? 'games',
          categoryLabel: String(data.categoryLabel ?? 'Games'),
          deliverySpeed: String(data.deliverySpeed ?? 'Instant'),
          inputKind: (data.inputKind as TopupProduct['inputKind']) ?? 'uid',
          inputLabel: String(data.inputLabel ?? 'Player ID'),
          inputPlaceholder: String(data.inputPlaceholder ?? 'Enter ID'),
          secondaryInputLabel: data.secondaryInputLabel
            ? String(data.secondaryInputLabel)
            : undefined,
          secondaryInputPlaceholder: data.secondaryInputPlaceholder
            ? String(data.secondaryInputPlaceholder)
            : undefined,
          imageUrl: data.imageUrl ? String(data.imageUrl) : undefined,
          accentFrom: String(data.accentFrom ?? '#4f46e5'),
          accentTo: String(data.accentTo ?? '#7c3aed'),
          iconKey: (data.iconKey as TopupProduct['iconKey']) ?? 'gamepad',
          isActive: data.isActive !== false,
          sortOrder: Number(data.sortOrder ?? 999),
          instructions: Array.isArray(data.instructions)
            ? data.instructions.map((s) => String(s))
            : [],
          packages: rawPkgs.map((p: Record<string, unknown>) => ({
            id: String(p.id ?? ''),
            label: String(p.label ?? ''),
            priceBdt: Number(p.priceBdt ?? 0),
            unitAmount: p.unitAmount ? String(p.unitAmount) : undefined,
            bonus: p.bonus ? String(p.bonus) : undefined,
            popular: Boolean(p.popular),
            isActive: p.isActive !== false,
          })),
          inputFields: normalizeCustomInputFields(data.inputFields).length > 0
            ? normalizeCustomInputFields(data.inputFields)
            : undefined,
          accountOptions: normalizeAccountOptionsGroup(
            data.accountOptions,
            'Select Account Type',
            data.accountOptionsGroupLabel
          ),
        };
      })
      .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));

    return { products: items, isCloudBacked: true };
  } catch (error) {
    return {
      products: [],
      isCloudBacked: false,
      error: error instanceof Error ? error.message : 'Unable to load catalog.',
    };
  }
}

export async function fetchPaymentChannels(): Promise<MfsChannel[]> {
  try {
    const snap = await getDoc(doc(db, 'siteSettings', 'paymentChannels'));
    if (!snap.exists()) {
      return [];
    }
    const data = snap.data();
    if (!Array.isArray(data.channels) || data.channels.length === 0) {
      return [];
    }
    return data.channels.map((ch: Record<string, unknown>) => ({
      id: (ch.id as MfsChannel['id']) ?? 'bkash',
      name: String(ch.name ?? 'bKash'),
      accountType: String(ch.accountType ?? 'Personal'),
      merchantNumber: String(ch.merchantNumber ?? ''),
      colorClass: String(ch.colorClass ?? 'bg-rose-600'),
      badgeText: String(ch.badgeText ?? 'bK'),
      isActive: ch.isActive !== false,
    }));
  } catch {
    return [];
  }
}

export async function fetchUserOrders(uid: string): Promise<OrderRecord[]> {
  const path = 'orders';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        orderNumber: String(data.orderNumber ?? ''),
        userId: String(data.userId ?? uid),
        userEmail: data.userEmail ? String(data.userEmail) : undefined,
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
        paymentTxnId: data.paymentTxnId ? String(data.paymentTxnId) : undefined,
        paidAmount:
          typeof data.paidAmount === 'number' ? Number(data.paidAmount) : undefined,
        paidAtMs: data.paidAt ? tsToMillis(data.paidAt) : undefined,
        status: (data.status as OrderRecord['status']) ?? 'Processing',
        orderDetails: data.orderDetails && typeof data.orderDetails === 'object'
          ? (data.orderDetails as Record<string, string>)
          : undefined,
        couponCode: data.couponCode ? String(data.couponCode) : undefined,
        discountBdt:
          typeof data.discountBdt === 'number' ? Number(data.discountBdt) : undefined,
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

export async function fetchUserDeposits(uid: string): Promise<DepositRecord[]> {
  const path = 'deposits';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        depositNumber: String(data.depositNumber ?? ''),
        userId: String(data.userId ?? uid),
        userEmail: data.userEmail ? String(data.userEmail) : undefined,
        userName: data.userName ? String(data.userName) : undefined,
        method: (data.method as DepositRecord['method']) ?? 'bkash',
        amountBdt: Number(data.amountBdt ?? 0),
        senderNumber: String(data.senderNumber ?? ''),
        trxId: String(data.trxId ?? ''),
        status: (data.status as DepositRecord['status']) ?? 'Pending',
        createdAtMs: tsToMillis(data.createdAt),
        updatedAtMs: data.updatedAt ? tsToMillis(data.updatedAt) : undefined,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

function mapFeedSnapshotDocs(
  docs: Array<{ id: string; data: () => Record<string, unknown> }>
): FeedItem[] {
  return docs.map((d) => {
    const data = d.data();
    const rawStatus = String(data.status ?? 'Pending');
    const status: FeedItem['status'] =
      rawStatus === 'Completed' ||
      rawStatus === 'Processing' ||
      rawStatus === 'Paid' ||
      rawStatus === 'Pending' ||
      rawStatus === 'Failed' ||
      rawStatus === 'Cancelled'
        ? rawStatus
        : 'Pending';
    return {
      id: d.id,
      orderId: data.orderId ? String(data.orderId) : undefined,
      orderNumber: data.orderNumber ? String(data.orderNumber) : undefined,
      customerAlias: String(data.customerAlias ?? '').trim() || 'Customer',
      productTitle: String(data.productTitle ?? ''),
      packageLabel: String(data.packageLabel ?? ''),
      amountBdt: Number(data.amountBdt ?? 0),
      status,
      createdAtMs: tsToMillis(data.createdAt),
    };
  });
}

export async function fetchPublicFeed(): Promise<FeedItem[]> {
  const path = 'recentFeed';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(20));
  const snap = await getDocs(q);
  if (snap.empty) {
    return [];
  }
  const cloudItems = mapFeedSnapshotDocs(snap.docs);
  return selectLatestFeedItems(cloudItems, 10);
}

export function subscribePublicFeed(
  onUpdate: (items: FeedItem[]) => void,
  onError?: (message?: string) => void
): () => void {
  const path = 'recentFeed';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(20));
  return onSnapshot(
    q,
    (snap) => {
      if (snap.empty) {
        onUpdate([]);
        return;
      }
      const cloudItems = mapFeedSnapshotDocs(snap.docs);
      onUpdate(selectLatestFeedItems(cloudItems, 10));
    },
    (error) => {
      if ((import.meta as { env?: { DEV?: boolean } }).env?.DEV) {
        console.warn('Public recentFeed listener error:', error.message);
      }
      onError?.(error.message);
    }
  );
}

export interface SubmitDepositInput {
  user: User | null;
  method: Exclude<PaymentMethodId, 'wallet'>;
  amountBdt: number;
  senderNumber: string;
  trxId: string;
}

export async function submitWalletDeposit(
  input: SubmitDepositInput
): Promise<{ deposit: DepositRecord; newWalletBalance?: number }> {
  if (!input.user) {
    throw new Error('Authentication required. Please sign in to add money.');
  }

  const uid = input.user.uid;
  const userEmail = resolveFirebaseUserEmail(input.user, auth.currentUser?.email);
  const userName = (input.user.displayName ?? 'User').slice(0, 80);
  const cleanMethod = (String(input.method || 'bkash').trim() || 'bkash').slice(0, 64);
  const cleanAmountBdt = Math.round(Number(input.amountBdt));
  const cleanSender = input.senderNumber.trim().slice(0, 32);
  const cleanTrx = input.trxId.trim().slice(0, 40);
  const depositId = makeDocId('dep');
  const depositRef = doc(db, 'deposits', depositId);
  const counterRef = doc(db, 'counters', 'deposits');

  try {
    const depositNumber = await runTransaction(db, async (tx) => {
      const counterSnap = await tx.get(counterRef);
      const counterExists = counterSnap.exists();
      const prevNumber = counterExists
        ? Number(counterSnap.data()?.lastNumber ?? 10000)
        : 10000;
      const nextNumber =
        counterExists && Number.isFinite(prevNumber) && prevNumber >= 10000
          ? Math.floor(prevNumber) + 1
          : 10001;
      const generatedDepositNumber = `DP-${nextNumber}`;

      if (counterExists) {
        tx.update(counterRef, {
          lastNumber: nextNumber,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(counterRef, {
          lastNumber: nextNumber,
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(depositRef, {
        depositNumber: generatedDepositNumber,
        userId: uid,
        userEmail,
        userName,
        method: cleanMethod,
        amountBdt: cleanAmountBdt,
        senderNumber: cleanSender,
        trxId: cleanTrx,
        status: 'Pending',
        createdAt: serverTimestamp(),
      });

      return generatedDepositNumber;
    });

    const deposit: DepositRecord = {
      id: depositId,
      depositNumber,
      userId: uid,
      userEmail,
      userName,
      method: cleanMethod as Exclude<PaymentMethodId, 'wallet'>,
      amountBdt: cleanAmountBdt,
      senderNumber: cleanSender,
      trxId: cleanTrx,
      status: 'Pending',
      createdAtMs: Date.now(),
    };

    return { deposit };
  } catch (error) {
    if ((import.meta as { env?: { DEV?: boolean } }).env?.DEV) {
      console.error('[WalletDeposit] Deposit transaction failed:', error);
    }
    handleFirestoreError(error, OperationType.WRITE, `deposits/${depositId}`);
  }
}

export async function fetchUserTickets(uid: string): Promise<SupportTicket[]> {
  const path = 'tickets';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ticketNumber: String(data.ticketNumber ?? ''),
        userId: String(data.userId ?? uid),
        userName: String(data.userName ?? ''),
        userEmail: String(data.userEmail ?? ''),
        category: (data.category as TicketCategory) ?? 'Other',
        orderNumber: String(data.orderNumber ?? ''),
        subject: String(data.subject ?? ''),
        message: String(data.message ?? ''),
        status: (data.status as SupportTicket['status']) ?? 'Open',
        adminReply: data.adminReply ? String(data.adminReply) : undefined,
        repliedAtMs: data.repliedAt ? tsToMillis(data.repliedAt) : undefined,
        createdAtMs: tsToMillis(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface SubmitTicketInput {
  user: User | null;
  userName: string;
  userEmail: string;
  category: TicketCategory;
  orderNumber: string;
  subject: string;
  message: string;
}

export async function submitSupportTicket(
  input: SubmitTicketInput
): Promise<SupportTicket> {
  if (!input.user) {
    throw new Error('Authentication required. Please sign in to submit a ticket.');
  }

  const ticketNumber = generateTicketNumber(
    Date.now() + Math.floor(Math.random() * 1000)
  );
  const safeName =
    input.userName.trim().slice(0, 80) ||
    input.user.displayName?.slice(0, 80) ||
    'Customer';
  const resolvedUserEmail = resolveFirebaseUserEmail(
    input.user,
    auth.currentUser?.email
  );
  const safeEmail = input.userEmail.trim().slice(0, 120) || resolvedUserEmail;
  const safeOrder = input.orderNumber.trim().slice(0, 32);
  const safeSubject = input.subject.trim().slice(0, 120);
  const safeMessage = input.message.trim().slice(0, 1000);

  const uid = input.user.uid;
  const ticketId = makeDocId('tkt');
  const ticketRef = doc(db, 'tickets', ticketId);

  try {
    await setDoc(ticketRef, {
      ticketNumber,
      userId: uid,
      userName: safeName,
      userEmail: safeEmail || resolvedUserEmail,
      category: input.category,
      orderNumber: safeOrder,
      subject: safeSubject,
      message: safeMessage,
      status: 'Open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      id: ticketId,
      ticketNumber,
      userId: uid,
      userName: safeName,
      userEmail: safeEmail || resolvedUserEmail,
      category: input.category,
      orderNumber: safeOrder,
      subject: safeSubject,
      message: safeMessage,
      status: 'Open',
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tickets/${ticketId}`);
  }
}

export async function fetchUserRefundRequests(uid: string): Promise<RefundRequest[]> {
  const path = 'refundRequests';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        requestNumber: String(data.requestNumber ?? ''),
        orderId: String(data.orderId ?? ''),
        orderNumber: String(data.orderNumber ?? ''),
        userId: String(data.userId ?? uid),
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

export interface SubmitRefundInput {
  user: User | null;
  order: OrderRecord;
  reason: string;
}

export async function submitRefundRequest(
  input: SubmitRefundInput
): Promise<RefundRequest> {
  if (input.order.status === 'Cancelled') {
    throw new Error('Cancelled orders are not eligible for a refund request.');
  }
  const check = validateRefundReason(input.reason);
  if (!check.valid) {
    throw new Error(check.error ?? 'Invalid refund reason.');
  }

  const cleanReason = input.reason.trim().slice(0, 500);
  const requestNumber = generateRefundNumber(
    Date.now() + Math.floor(Math.random() * 1000)
  );
  const refundId = `ref_${input.order.id}`;

  if (!input.user) {
    throw new Error('Authentication required. Please sign in to request a refund.');
  }

  const uid = input.user.uid;
  const userEmail =
    resolveFirebaseUserEmail(input.user, auth.currentUser?.email) ||
    (input.order.userEmail ?? '').slice(0, 120);
  const safeName = (input.order.customerName || input.user.displayName || 'Gamer').slice(0, 80);
  const refundRef = doc(db, 'refundRequests', refundId);

  try {
    const payload: Record<string, unknown> = {
      requestNumber,
      orderId: input.order.id,
      orderNumber: input.order.orderNumber.slice(0, 32),
      userId: uid,
      customerName: safeName,
      productTitle: input.order.productTitle.slice(0, 100),
      packageLabel: input.order.packageLabel.slice(0, 100),
      amountBdt: input.order.amountBdt,
      reason: cleanReason,
      status: 'Pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (userEmail) {
      payload.userEmail = userEmail;
    }

    await setDoc(refundRef, payload);

    return {
      id: refundId,
      requestNumber,
      orderId: input.order.id,
      orderNumber: input.order.orderNumber,
      userId: uid,
      userEmail: userEmail || undefined,
      customerName: safeName,
      productTitle: input.order.productTitle,
      packageLabel: input.order.packageLabel,
      amountBdt: input.order.amountBdt,
      reason: cleanReason,
      status: 'Pending',
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `refundRequests/${refundId}`);
  }
}

function serializeCartItemsForFirestore(items: CartItem[]): Array<Record<string, unknown>> {
  return items.slice(0, 25).map((item) => {
    const clean: Record<string, unknown> = {
      id: item.id.slice(0, 64),
      productId: item.productId.slice(0, 64),
      productTitle: item.productTitle.slice(0, 100),
      categoryLabel: item.categoryLabel.slice(0, 60),
      deliverySpeed: item.deliverySpeed.slice(0, 60),
      accentFrom: item.accentFrom.slice(0, 24),
      accentTo: item.accentTo.slice(0, 24),
      iconKey: item.iconKey,
      packageId: item.packageId.slice(0, 64),
      packageLabel: item.packageLabel.slice(0, 100),
      unitPriceBdt: Math.max(1, Math.round(item.unitPriceBdt)),
      quantity: clampQuantity(item.quantity),
      playerUid: (item.playerUid || 'Custom Account').slice(0, 100),
      zoneId: (item.zoneId || '').slice(0, 40),
      addedAtMs: Number.isFinite(item.addedAtMs) ? item.addedAtMs : Date.now(),
    };
    if (item.imageUrl) {
      clean.imageUrl = item.imageUrl.slice(0, 500);
    }
    if (item.customerName) {
      clean.customerName = item.customerName.slice(0, 80);
    }
    if (item.orderDetails && Object.keys(item.orderDetails).length > 0) {
      const redactedDetails = redactOrderDetails(item.orderDetails, REDACTED_CART_PLACEHOLDER);
      if (redactedDetails) {
        clean.orderDetails = redactedDetails;
      }
    }
    return clean;
  });
}

export async function fetchUserCart(uid: string): Promise<CartState | null> {
  if (!uid) return null;
  const path = `carts/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'carts', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    const rawItems = Array.isArray(data.items)
      ? data.items.map((item) => sanitizeCartItem(item)).filter(Boolean)
      : [];
    return sanitizeCartState({
      items: rawItems,
      couponCode: typeof data.couponCode === 'string' ? data.couponCode : '',
      updatedAtMs: tsToMillis(data.updatedAt),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserCart(user: User, cartState: CartState): Promise<void> {
  const path = `carts/${user.uid}`;
  try {
    await setDoc(doc(db, 'carts', user.uid), {
      userId: user.uid,
      items: serializeCartItemsForFirestore(cartState.items),
      couponCode: normalizeCouponCode(cartState.couponCode),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function clearUserCart(user: User): Promise<void> {
  const path = `carts/${user.uid}`;
  try {
    await setDoc(doc(db, 'carts', user.uid), {
      userId: user.uid,
      items: [],
      couponCode: '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface CartCheckoutInput {
  user: User | null;
  items: CartItem[];
  couponCode?: string;
  totalDiscountBdt?: number;
  customerName: string;
  billingEmail?: string;
  billingPhone?: string;
  billingAddress?: string;
  paymentMethod: PaymentMethodId;
  senderNumber: string;
  trxId: string;
}

export interface CartCheckoutResult {
  orders: OrderRecord[];
  feedItems: FeedItem[];
  newWalletBalance?: number;
  totalPaidBdt: number;
}

export async function submitCartCheckout(
  input: CartCheckoutInput
): Promise<CartCheckoutResult> {
  if (!input.user) {
    throw new Error('Authentication required. Please sign in to place an order.');
  }
  if (!input.items || input.items.length === 0) {
    throw new Error('Your cart is empty.');
  }

  for (const item of input.items) {
    if (item.orderDetails && typeof item.orderDetails === 'object') {
      for (const [key, val] of Object.entries(item.orderDetails)) {
        if (String(val ?? '').trim() === REDACTED_CART_PLACEHOLDER) {
          throw new Error(`Please re-enter "${key}" before placing your order.`);
        }
      }
    }
  }

  const safeName = resolveRealCustomerName(
    input.customerName,
    input.user.displayName
  );
  const safeBillingEmail = (input.billingEmail ?? '').trim().slice(0, 120);
  const safeBillingPhone = (input.billingPhone ?? '').trim().slice(0, 20);
  const safeBillingAddress = (input.billingAddress ?? '').trim().slice(0, 300);
  const cleanCoupon = normalizeCouponCode(input.couponCode || '');

  const idToken = await input.user.getIdToken();
  const res = await fetch('/api/orders/create', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      items: input.items.map((item) => ({
        productId: item.productId,
        packageId: item.packageId,
        quantity: clampQuantity(item.quantity),
        playerUid: item.playerUid,
        zoneId: item.zoneId,
        ...(item.orderDetails ? { orderDetails: item.orderDetails } : {}),
      })),
      couponCode: cleanCoupon,
      customerName: safeName,
      billing: {
        name: safeName,
        email: safeBillingEmail,
        phone: safeBillingPhone,
        address: safeBillingAddress,
      },
      paymentMethod: input.paymentMethod,
      senderNumber: input.paymentMethod === 'wallet' ? '' : input.senderNumber.trim(),
      trxId: input.paymentMethod === 'wallet' ? '' : input.trxId.trim(),
    }),
  });

  const body = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    orders?: OrderRecord[];
    feedItems?: FeedItem[];
    newWalletBalance?: number;
    totalPaidBdt?: number;
  };

  if (!res.ok || !body.ok || !Array.isArray(body.orders) || !Array.isArray(body.feedItems)) {
    throw new Error(
      body.error || 'Unable to complete checkout right now. Please try again.'
    );
  }

  return {
    orders: body.orders,
    feedItems: body.feedItems,
    ...(typeof body.newWalletBalance === 'number'
      ? { newWalletBalance: body.newWalletBalance }
      : {}),
    totalPaidBdt: Number(body.totalPaidBdt ?? 0),
  };
}
