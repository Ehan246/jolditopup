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
import {
  CATALOG_PRODUCTS,
  INITIAL_FEED_ITEMS,
  MFS_CHANNELS,
} from '../data/catalog';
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
  TopupPackage,
  TopupProduct,
  UserProfile,
} from '../types/store';
import {
  allocateDiscountAcrossItems,
  clampQuantity,
  normalizeCouponCode,
  sanitizeCartItem,
  sanitizeCartState,
} from '../utils/cartLogic';
import {
  isRealtimeAdminSnapshotTrue,
  normalizeAccountOptionsGroup,
  normalizeCustomInputFields,
} from '../utils/adminLogic';
import {
  computeWalletDeduction,
  generateOrderNumber,
  maskCustomerName,
  resolveRealCustomerName,
  selectLatestFeedItems,
} from '../utils/orderLogic';
import {
  generateRefundNumber,
  generateTicketNumber,
  validateRefundReason,
} from '../utils/dashboardLogic';
import { countUserCouponUses, validateDynamicCoupon } from '../utils/couponLogic';
import {
  buildExistingUserProfileSyncPatch,
  buildNewUserProfileFields,
  resolveFirebaseUserEmail,
} from '../utils/userProfileSync';
import { fetchUserCouponUsages, mapCouponSnapshotDoc } from './couponService';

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
}> {
  try {
    const q = query(collection(db, 'catalogProducts'), limit(120));
    const snap = await getDocs(q);
    if (snap.empty) {
      return {
        products: CATALOG_PRODUCTS.map((p, idx) => ({
          ...p,
          isActive: p.isActive ?? true,
          sortOrder: idx,
          packages: p.packages.map((pkg) => ({
            ...pkg,
            isActive: pkg.isActive ?? true,
          })),
        })),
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
  } catch {
    return {
      products: CATALOG_PRODUCTS.map((p, idx) => ({
        ...p,
        isActive: p.isActive ?? true,
        sortOrder: idx,
        packages: p.packages.map((pkg) => ({
          ...pkg,
          isActive: pkg.isActive ?? true,
        })),
      })),
      isCloudBacked: false,
    };
  }
}

export async function fetchPaymentChannels(): Promise<MfsChannel[]> {
  try {
    const snap = await getDoc(doc(db, 'siteSettings', 'paymentChannels'));
    if (!snap.exists()) {
      return MFS_CHANNELS.map((c) => ({ ...c, isActive: true }));
    }
    const data = snap.data();
    if (!Array.isArray(data.channels) || data.channels.length === 0) {
      return MFS_CHANNELS.map((c) => ({ ...c, isActive: true }));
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
    return MFS_CHANNELS.map((c) => ({ ...c, isActive: true }));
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
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(20));
    const snap = await getDocs(q);
    if (snap.empty) {
      return selectLatestFeedItems(INITIAL_FEED_ITEMS, 10);
    }
    const cloudItems = mapFeedSnapshotDocs(snap.docs);
    return selectLatestFeedItems(cloudItems, 10);
  } catch {
    return selectLatestFeedItems(INITIAL_FEED_ITEMS, 10);
  }
}

export function subscribePublicFeed(
  onUpdate: (items: FeedItem[]) => void
): () => void {
  const path = 'recentFeed';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(20));
  return onSnapshot(
    q,
    (snap) => {
      if (snap.empty) {
        onUpdate(selectLatestFeedItems(INITIAL_FEED_ITEMS, 10));
        return;
      }
      const cloudItems = mapFeedSnapshotDocs(snap.docs);
      onUpdate(selectLatestFeedItems(cloudItems, 10));
    },
    (error) => {
      console.warn('Public recentFeed listener fallback:', error.message);
      onUpdate(selectLatestFeedItems(INITIAL_FEED_ITEMS, 10));
    }
  );
}

export interface PlaceOrderInput {
  user: User | null;
  customerName: string;
  product: TopupProduct;
  pkg: TopupPackage;
  quantity: number;
  playerUid: string;
  zoneId: string;
  orderDetails?: Record<string, string>;
  paymentMethod: PaymentMethodId;
  senderNumber: string;
  trxId: string;
}

export interface PlaceOrderResult {
  order: OrderRecord;
  newWalletBalance?: number;
  feedItem: FeedItem;
}

export async function submitTopupOrder(input: PlaceOrderInput): Promise<PlaceOrderResult> {
  const totalBdt = input.pkg.priceBdt * Math.max(1, Math.min(10, input.quantity));
  const orderNumber = generateOrderNumber(Date.now() + Math.floor(Math.random() * 1000));
  const packageLabel =
    input.quantity > 1 ? `${input.quantity}X ${input.pkg.label}` : input.pkg.label;
  const status: OrderRecord['status'] = 'Pending';
  console.log('Order created with status:', status);
  if (!input.user) {
    throw new Error('Authentication required. Please sign in to place an order.');
  }

  let safeName = resolveRealCustomerName(
    input.customerName,
    input.user.displayName
  );
  const cleanOrderDetails = input.orderDetails && typeof input.orderDetails === 'object'
    ? Object.fromEntries(
        Object.entries(input.orderDetails).map(([k, v]) => [k.slice(0, 40), String(v ?? '').slice(0, 300)])
      )
    : undefined;

  const uid = input.user.uid;
  const userEmail = resolveFirebaseUserEmail(input.user, auth.currentUser?.email);
  const orderId = makeDocId('ord');
  const feedId = `feed_${orderId}`;
  const orderRef = doc(db, 'orders', orderId);
  const feedRef = doc(db, 'recentFeed', feedId);
  const userRef = doc(db, 'users', uid);

  console.log('submitTopupOrder auth check:', {
    currentUserUid: auth.currentUser?.uid ?? null,
    inputUserUid: uid,
    orderPath: `orders/${orderId}`,
  });

  if (input.paymentMethod === 'wallet') {
    const userPreSnap = await getDoc(userRef);
    if (!userPreSnap.exists()) {
      throw new Error('User wallet profile not found. Please refresh and try again.');
    }
    if (safeName === 'Customer') {
      safeName = resolveRealCustomerName(
        input.customerName,
        input.user.displayName,
        String(userPreSnap.data()?.displayName ?? '')
      );
    }
    const currentBalance = Number(userPreSnap.data()?.walletBalance ?? 0);
    console.log('Wallet payment starting. Current balance:', currentBalance);
    if (currentBalance < totalBdt) {
      throw new Error('Insufficient wallet balance');
    }
  } else if (safeName === 'Customer') {
    try {
      const userPreSnap = await getDoc(userRef);
      if (userPreSnap.exists()) {
        safeName = resolveRealCustomerName(
          input.customerName,
          input.user.displayName,
          String(userPreSnap.data()?.displayName ?? '')
        );
      }
    } catch {
      // Non-fatal: keep resolved name
    }
  }

  try {
    const newBalance = await runTransaction(db, async (tx) => {
      let updatedWallet: number | undefined;

      // (a) read users/{uid}
      if (input.paymentMethod === 'wallet') {
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists()) {
          throw new Error('User wallet profile not found. Please refresh and try again.');
        }
        const oldBalance = Number(userSnap.data()?.walletBalance ?? 0);

        // (b) verify balance
        if (oldBalance < totalBdt) {
          throw new Error('Insufficient wallet balance');
        }
        updatedWallet = oldBalance - totalBdt;
      }

      const resolvedPlayerUid = (
        input.playerUid.trim() ||
        (cleanOrderDetails ? 'Custom Account' : '')
      ).slice(0, 100);

      const orderPayload: Record<string, unknown> = {
        orderNumber,
        userId: uid,
        userEmail,
        customerName: safeName,
        productId: input.product.id.slice(0, 64),
        productTitle: input.product.title.slice(0, 100),
        packageId: input.pkg.id.slice(0, 64),
        packageLabel: packageLabel.slice(0, 100),
        amountBdt: totalBdt,
        playerUid: resolvedPlayerUid,
        zoneId: input.zoneId.trim().slice(0, 40),
        paymentMethod: String(input.paymentMethod).trim().slice(0, 64),
        senderNumber:
          input.paymentMethod === 'wallet' ? '' : input.senderNumber.trim().slice(0, 32),
        trxId: input.paymentMethod === 'wallet' ? '' : input.trxId.trim().slice(0, 40),
        status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (cleanOrderDetails) {
        orderPayload.orderDetails = cleanOrderDetails;
      }

      // (c) write the order to orders/{orderId}
      tx.set(orderRef, orderPayload);

      // (d) update users/{uid}.walletBalance to oldBalance - totalBdt
      if (input.paymentMethod === 'wallet' && typeof updatedWallet === 'number') {
        tx.update(userRef, {
          walletBalance: updatedWallet,
          updatedAt: serverTimestamp(),
        });
      }

      // (e) write the recentFeed entry
      tx.set(feedRef, {
        orderId,
        orderNumber,
        userId: uid,
        customerAlias: maskCustomerName(safeName).slice(0, 40),
        productTitle: input.product.title.slice(0, 100),
        packageLabel: packageLabel.slice(0, 100),
        amountBdt: totalBdt,
        status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      return updatedWallet;
    });

    if (input.paymentMethod === 'wallet' && typeof newBalance === 'number') {
      console.log('Wallet deducted. New balance:', newBalance);
    }

    const order: OrderRecord = {
      id: orderId,
      orderNumber,
      userId: uid,
      userEmail,
      customerName: safeName,
      productId: input.product.id,
      productTitle: input.product.title,
      packageId: input.pkg.id,
      packageLabel,
      amountBdt: totalBdt,
      playerUid: input.playerUid.trim(),
      zoneId: input.zoneId.trim(),
      orderDetails: cleanOrderDetails,
      paymentMethod: input.paymentMethod,
      senderNumber: input.senderNumber.trim(),
      trxId: input.trxId.trim(),
      status,
      createdAtMs: Date.now(),
    };

    const feedItem: FeedItem = {
      id: feedId,
      orderId,
      orderNumber,
      customerAlias: maskCustomerName(safeName),
      productTitle: input.product.title,
      packageLabel,
      amountBdt: totalBdt,
      status,
      createdAtMs: Date.now(),
    };

    return { order, newWalletBalance: newBalance, feedItem };
  } catch (error) {
    if (input.paymentMethod === 'wallet') {
      console.error('Wallet deduction failed:', error);
    }
    if (error instanceof Error && error.message.includes('Insufficient wallet balance')) {
      throw error;
    }
    console.error('[submitTopupOrder] Transaction error details:', error);
    handleFirestoreError(error, OperationType.WRITE, `orders/${orderId}`);
  }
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

  console.log('[WalletDeposit] Starting deposit transaction:', {
    depositId,
    depositPath: `deposits/${depositId}`,
    counterPath: 'counters/deposits',
    userId: uid,
    authCurrentUserUid: auth.currentUser?.uid ?? null,
    email: userEmail,
    emailVerified: input.user.emailVerified,
    method: cleanMethod,
    amountBdt: cleanAmountBdt,
    senderNumber: cleanSender,
    trxId: cleanTrx,
    status: 'Pending',
  });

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

      console.log('[WalletDeposit] Generated unique depositNumber in transaction:', {
        depositNumber: generatedDepositNumber,
        counterExists,
        nextNumber,
      });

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

    console.log('[WalletDeposit] Deposit transaction committed successfully:', {
      depositId,
      depositNumber,
      userId: uid,
      method: cleanMethod,
      amountBdt: cleanAmountBdt,
      status: 'Pending',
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
    console.error('[WalletDeposit] Deposit transaction failed:', {
      depositId,
      userId: uid,
      emailVerified: input.user.emailVerified,
      method: cleanMethod,
      error,
    });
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
      clean.orderDetails = Object.fromEntries(
        Object.entries(item.orderDetails)
          .slice(0, 20)
          .map(([k, v]) => [k.slice(0, 40), String(v ?? '').slice(0, 300)])
      );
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

  const status: OrderRecord['status'] = 'Pending';
  console.log('Order created with status:', status);

  const uid = input.user.uid;
  const userEmail = resolveFirebaseUserEmail(input.user, auth.currentUser?.email);
  let safeName = resolveRealCustomerName(
    input.customerName,
    input.user.displayName
  );
  const safeBillingEmail = (input.billingEmail ?? '').trim().slice(0, 120);
  const safeBillingPhone = (input.billingPhone ?? '').trim().slice(0, 20);
  const safeBillingAddress = (input.billingAddress ?? '').trim().slice(0, 300);
  const cleanCoupon = normalizeCouponCode(input.couponCode || '');

  const rawSubtotalBdt = input.items.reduce(
    (sum, item) =>
      sum + Math.max(1, Math.round(item.unitPriceBdt)) * clampQuantity(item.quantity),
    0
  );

  // Fetch current user's past coupon redemptions before starting transaction (queries cannot run inside client tx)
  const priorUsages = cleanCoupon ? await fetchUserCouponUsages(uid) : [];

  const userRef = doc(db, 'users', uid);
  const cartRef = doc(db, 'carts', uid);
  const couponRef = cleanCoupon ? doc(db, 'coupons', cleanCoupon) : null;
  const baseSeed = Date.now() + Math.floor(Math.random() * 1000);

  const preparedMeta = input.items.map((item, index) => {
    const orderId = makeDocId(`ord_${index}`);
    const feedId = `feed_${orderId}`;
    const orderNumber = generateOrderNumber(baseSeed + index * 37);
    const qty = clampQuantity(item.quantity);
    const packageLabel =
      qty > 1 ? `${qty}X ${item.packageLabel}` : item.packageLabel;

    return {
      item,
      orderId,
      feedId,
      orderNumber,
      packageLabel: packageLabel.slice(0, 100),
      orderRef: doc(db, 'orders', orderId),
      feedRef: doc(db, 'recentFeed', feedId),
    };
  });

  const usageId = cleanCoupon ? makeDocId('cpnuse') : '';
  const usageRef = cleanCoupon ? doc(db, 'couponUsages', usageId) : null;

  console.log('[submitCartCheckout] Starting order transaction:', {
    userId: uid,
    authCurrentUserUid: auth.currentUser?.uid ?? null,
    emailVerified: input.user.emailVerified,
    paymentMethod: input.paymentMethod,
    itemCount: input.items.length,
    subtotalBdt: rawSubtotalBdt,
    couponCode: cleanCoupon || null,
  });

  if (input.paymentMethod === 'wallet') {
    const userPreSnap = await getDoc(userRef);
    if (!userPreSnap.exists()) {
      throw new Error('User wallet profile not found. Please refresh and try again.');
    }
    if (safeName === 'Customer') {
      safeName = resolveRealCustomerName(
        input.customerName,
        input.user.displayName,
        String(userPreSnap.data()?.displayName ?? '')
      );
    }
    const currentBalance = Number(userPreSnap.data()?.walletBalance ?? 0);
    console.log('Wallet payment starting. Current balance:', currentBalance);
  } else if (safeName === 'Customer') {
    try {
      const userPreSnap = await getDoc(userRef);
      if (userPreSnap.exists()) {
        safeName = resolveRealCustomerName(
          input.customerName,
          input.user.displayName,
          String(userPreSnap.data()?.displayName ?? '')
        );
      }
    } catch {
      // Non-fatal: keep resolved name
    }
  }

  try {
    const txOutcome = await runTransaction(db, async (tx) => {
      // ALL reads MUST precede ALL writes inside a Firestore transaction
      const couponSnap = couponRef ? await tx.get(couponRef) : null;
      const userSnap = input.paymentMethod === 'wallet' ? await tx.get(userRef) : null;

      let effectiveDiscountBdt = 0;
      let validatedCouponCode = '';
      let nextCouponUsedCount = 0;

      if (cleanCoupon && couponRef) {
        if (!couponSnap || !couponSnap.exists()) {
          throw new Error('Invalid coupon');
        }
        const couponRecord = mapCouponSnapshotDoc(
          couponSnap.id,
          couponSnap.data() as Record<string, unknown>
        );
        const priorCount = countUserCouponUses(priorUsages, couponRecord.code, uid);
        const couponCheck = validateDynamicCoupon({
          code: cleanCoupon,
          coupons: [couponRecord],
          subtotalBdt: rawSubtotalBdt,
          userUsagesCount: priorCount,
        });
        if (!couponCheck.valid || !couponCheck.coupon) {
          throw new Error(couponCheck.error || 'Coupon is no longer valid.');
        }
        validatedCouponCode = couponCheck.coupon.code;
        effectiveDiscountBdt = couponCheck.discountBdt;
        nextCouponUsedCount = couponRecord.usedCount + 1;
      }

      const allocatedLines = allocateDiscountAcrossItems(
        input.items,
        effectiveDiscountBdt
      );
      const totalPayableBdt = allocatedLines.reduce(
        (sum, line) => sum + line.finalAmountBdt,
        0
      );
      const totalRecordedDiscountBdt = allocatedLines.reduce(
        (sum, line) => sum + line.discountBdt,
        0
      );

      let updatedWallet: number | undefined;
      if (input.paymentMethod === 'wallet') {
        if (!userSnap || !userSnap.exists()) {
          throw new Error('User wallet profile not found. Please refresh and try again.');
        }
        const currentBal = Number(userSnap.data()?.walletBalance ?? 0);
        const deduction = computeWalletDeduction(currentBal, totalPayableBdt);
        if (!deduction.ok) {
          throw new Error(deduction.error);
        }
        updatedWallet = deduction.nextBalance;
        console.log('[WalletDeduction] Deducting wallet balance in transaction:', {
          userId: uid,
          emailVerified: input.user?.emailVerified ?? null,
          previousBalance: currentBal,
          deductAmountBdt: totalPayableBdt,
          nextBalance: updatedWallet,
          orderCount: preparedMeta.length,
        });
        tx.update(userRef, {
          walletBalance: updatedWallet,
          updatedAt: serverTimestamp(),
        });
      }

      if (validatedCouponCode && couponRef && usageRef) {
        tx.update(couponRef, {
          usedCount: nextCouponUsedCount,
          updatedAt: serverTimestamp(),
        });
        tx.set(usageRef, {
          couponId: couponRef.id,
          couponCode: validatedCouponCode,
          userId: uid,
          orderId: preparedMeta[0].orderId,
          orderNumber: preparedMeta[0].orderNumber,
          discountBdt: totalRecordedDiscountBdt,
          createdAt: serverTimestamp(),
        });
      }

      for (let idx = 0; idx < preparedMeta.length; idx += 1) {
        const meta = preparedMeta[idx];
        const line = allocatedLines[idx];
        const cleanOrderDetails =
          line.item.orderDetails && typeof line.item.orderDetails === 'object'
            ? Object.fromEntries(
                Object.entries(line.item.orderDetails).map(([k, v]) => [
                  k.slice(0, 40),
                  String(v ?? '').slice(0, 300),
                ])
              )
            : undefined;

        const orderPayload: Record<string, unknown> = {
          orderNumber: meta.orderNumber,
          userId: uid,
          userEmail,
          customerName: safeName,
          productId: line.item.productId.slice(0, 64),
          productTitle: line.item.productTitle.slice(0, 100),
          packageId: line.item.packageId.slice(0, 64),
          packageLabel: meta.packageLabel,
          amountBdt: line.finalAmountBdt,
          playerUid: (line.item.playerUid || 'Custom Account').trim().slice(0, 100),
          zoneId: (line.item.zoneId || '').trim().slice(0, 40),
          paymentMethod: String(input.paymentMethod).trim().slice(0, 64),
          senderNumber:
            input.paymentMethod === 'wallet' ? '' : input.senderNumber.trim().slice(0, 32),
          trxId: input.paymentMethod === 'wallet' ? '' : input.trxId.trim().slice(0, 40),
          status,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        if (cleanOrderDetails && Object.keys(cleanOrderDetails).length > 0) {
          orderPayload.orderDetails = cleanOrderDetails;
        }
        if (validatedCouponCode && line.discountBdt > 0) {
          orderPayload.couponCode = validatedCouponCode;
          orderPayload.discountBdt = line.discountBdt;
        }
        if (safeBillingEmail) {
          orderPayload.billingEmail = safeBillingEmail;
        }
        if (safeBillingPhone) {
          orderPayload.billingPhone = safeBillingPhone;
        }
        if (safeBillingAddress) {
          orderPayload.billingAddress = safeBillingAddress;
        }

        tx.set(meta.orderRef, orderPayload);

        tx.set(meta.feedRef, {
          orderId: meta.orderId,
          orderNumber: meta.orderNumber,
          userId: uid,
          customerAlias: maskCustomerName(safeName).slice(0, 40),
          productTitle: line.item.productTitle.slice(0, 100),
          packageLabel: meta.packageLabel,
          amountBdt: line.finalAmountBdt,
          status,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(cartRef, {
        userId: uid,
        items: [],
        couponCode: '',
        updatedAt: serverTimestamp(),
      });

      return {
        updatedWallet,
        allocatedLines,
        totalPayableBdt,
        validatedCouponCode,
      };
    });

    if (input.paymentMethod === 'wallet' && typeof txOutcome.updatedWallet === 'number') {
      console.log('Wallet deducted. New balance:', txOutcome.updatedWallet);
      console.log('[WalletDeduction] Transaction committed successfully:', {
        userId: uid,
        newWalletBalance: txOutcome.updatedWallet,
        totalPaidBdt: txOutcome.totalPayableBdt,
        orderIds: preparedMeta.map((m) => m.orderId),
      });
    }

    const nowMs = Date.now();
    const orders: OrderRecord[] = preparedMeta.map((meta, idx) => {
      const line = txOutcome.allocatedLines[idx];
      return {
        id: meta.orderId,
        orderNumber: meta.orderNumber,
        userId: uid,
        userEmail,
        customerName: safeName,
        productId: line.item.productId,
        productTitle: line.item.productTitle,
        packageId: line.item.packageId,
        packageLabel: meta.packageLabel,
        amountBdt: line.finalAmountBdt,
        playerUid: line.item.playerUid,
        zoneId: line.item.zoneId,
        orderDetails: line.item.orderDetails,
        couponCode:
          txOutcome.validatedCouponCode && line.discountBdt > 0
            ? txOutcome.validatedCouponCode
            : undefined,
        discountBdt: line.discountBdt > 0 ? line.discountBdt : undefined,
        billingEmail: safeBillingEmail || undefined,
        billingPhone: safeBillingPhone || undefined,
        billingAddress: safeBillingAddress || undefined,
        paymentMethod: input.paymentMethod,
        senderNumber: input.senderNumber.trim(),
        trxId: input.trxId.trim(),
        status,
        createdAtMs: nowMs,
      };
    });

    const feedItems: FeedItem[] = preparedMeta.map((meta, idx) => {
      const line = txOutcome.allocatedLines[idx];
      return {
        id: meta.feedId,
        orderId: meta.orderId,
        orderNumber: meta.orderNumber,
        customerAlias: maskCustomerName(safeName),
        productTitle: line.item.productTitle,
        packageLabel: meta.packageLabel,
        amountBdt: line.finalAmountBdt,
        status,
        createdAtMs: nowMs,
      };
    });

    return {
      orders,
      feedItems,
      newWalletBalance: txOutcome.updatedWallet,
      totalPaidBdt: txOutcome.totalPayableBdt,
    };
  } catch (error) {
    if (input.paymentMethod === 'wallet') {
      console.error('Wallet deduction failed:', error);
    }
    if (
      error instanceof Error &&
      (error.message.includes('Insufficient wallet balance') ||
        error.message.includes('Invalid coupon') ||
        error.message.includes('Coupon') ||
        error.message.includes('coupon') ||
        error.message.includes('Minimum order'))
    ) {
      throw error;
    }
    console.error('[submitCartCheckout] Transaction error details:', error);
    handleFirestoreError(error, OperationType.WRITE, 'orders');
  }
}
