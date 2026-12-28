import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  CouponDiscountType,
  CouponRecord,
  CouponUsageRecord,
} from '../types/store';
import {
  normalizeCouponCodeInput,
  type AdminCouponDraftInput,
} from '../utils/couponLogic';

function tsToMillis(val: unknown): number {
  if (val && typeof val === 'object' && 'toMillis' in val) {
    return (val as Timestamp).toMillis();
  }
  return Date.now();
}

export function mapCouponSnapshotDoc(
  id: string,
  data: Record<string, unknown>
): CouponRecord {
  const rawType = String(data.type ?? 'percent');
  const type: CouponDiscountType = rawType === 'fixed' ? 'fixed' : 'percent';
  const rawMax = Number(data.maxDiscount ?? 0);
  const rawUsageLimit = Number(data.usageLimit ?? 0);

  return {
    id,
    code: normalizeCouponCodeInput(String(data.code ?? id)),
    type,
    value: Math.max(0, Number(data.value ?? 0)),
    minOrderAmount: Math.max(0, Number(data.minOrderAmount ?? 0)),
    maxDiscount: rawMax > 0 ? rawMax : undefined,
    expiryDate:
      typeof data.expiryDate === 'string' && data.expiryDate.trim()
        ? data.expiryDate.trim()
        : undefined,
    usageLimit: rawUsageLimit > 0 ? rawUsageLimit : undefined,
    perUserLimit: Math.max(1, Math.round(Number(data.perUserLimit ?? 1))),
    usedCount: Math.max(0, Math.round(Number(data.usedCount ?? 0))),
    active: data.active !== false,
    createdAtMs: tsToMillis(data.createdAt),
    updatedAtMs: tsToMillis(data.updatedAt),
  };
}

export function subscribeCoupons(
  onUpdate: (coupons: CouponRecord[]) => void,
  onError?: (error: Error) => void
): () => void {
  const q = query(collection(db, 'coupons'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => mapCouponSnapshotDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onUpdate(list);
    },
    (error) => {
      console.warn('Coupons listener error:', error.message);
      onError?.(error);
    }
  );
}

export async function fetchCoupons(): Promise<CouponRecord[]> {
  const path = 'coupons';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs
      .map((d) => mapCouponSnapshotDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchUserCouponUsages(
  uid: string
): Promise<CouponUsageRecord[]> {
  if (!uid) return [];
  const path = 'couponUsages';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        couponId: String(data.couponId ?? ''),
        couponCode: normalizeCouponCodeInput(String(data.couponCode ?? '')),
        userId: String(data.userId ?? uid),
        orderId: String(data.orderId ?? ''),
        orderNumber: String(data.orderNumber ?? ''),
        discountBdt: Number(data.discountBdt ?? 0),
        createdAtMs: tsToMillis(data.createdAt),
      };
    });
  } catch (error) {
    console.warn('Failed to fetch user coupon usages:', error);
    return [];
  }
}

export async function saveCouponAdmin(
  draft: AdminCouponDraftInput,
  editingCoupon?: CouponRecord | null
): Promise<CouponRecord> {
  const normalizedCode = normalizeCouponCodeInput(
    editingCoupon ? editingCoupon.code : draft.code
  );
  const path = `coupons/${normalizedCode}`;
  const couponRef = doc(db, 'coupons', normalizedCode);

  const safeValue = Math.max(1, Math.round(Number(draft.value) || 0));
  const safeMinOrder = Math.max(0, Math.round(Number(draft.minOrderAmount) || 0));
  const safeMaxDiscount =
    draft.type === 'percent' && typeof draft.maxDiscount === 'number' && draft.maxDiscount > 0
      ? Math.round(draft.maxDiscount)
      : 0;
  const safeExpiryDate = (draft.expiryDate ?? '').trim().slice(0, 40);
  const safeUsageLimit =
    typeof draft.usageLimit === 'number' && draft.usageLimit > 0
      ? Math.round(draft.usageLimit)
      : 0;
  const safePerUserLimit = Math.max(1, Math.round(Number(draft.perUserLimit) || 1));

  try {
    if (editingCoupon) {
      await updateDoc(couponRef, {
        type: draft.type,
        value: safeValue,
        minOrderAmount: safeMinOrder,
        maxDiscount: safeMaxDiscount,
        expiryDate: safeExpiryDate,
        usageLimit: safeUsageLimit,
        perUserLimit: safePerUserLimit,
        active: Boolean(draft.active),
        updatedAt: serverTimestamp(),
      });
      return {
        ...editingCoupon,
        type: draft.type,
        value: safeValue,
        minOrderAmount: safeMinOrder,
        maxDiscount: safeMaxDiscount > 0 ? safeMaxDiscount : undefined,
        expiryDate: safeExpiryDate || undefined,
        usageLimit: safeUsageLimit > 0 ? safeUsageLimit : undefined,
        perUserLimit: safePerUserLimit,
        active: Boolean(draft.active),
        updatedAtMs: Date.now(),
      };
    }

    await setDoc(couponRef, {
      code: normalizedCode,
      type: draft.type,
      value: safeValue,
      minOrderAmount: safeMinOrder,
      maxDiscount: safeMaxDiscount,
      expiryDate: safeExpiryDate,
      usageLimit: safeUsageLimit,
      perUserLimit: safePerUserLimit,
      usedCount: 0,
      active: Boolean(draft.active),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const nowMs = Date.now();
    return {
      id: normalizedCode,
      code: normalizedCode,
      type: draft.type,
      value: safeValue,
      minOrderAmount: safeMinOrder,
      maxDiscount: safeMaxDiscount > 0 ? safeMaxDiscount : undefined,
      expiryDate: safeExpiryDate || undefined,
      usageLimit: safeUsageLimit > 0 ? safeUsageLimit : undefined,
      perUserLimit: safePerUserLimit,
      usedCount: 0,
      active: Boolean(draft.active),
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function toggleCouponActiveAdmin(
  couponId: string,
  active: boolean
): Promise<void> {
  const path = `coupons/${couponId}`;
  try {
    await updateDoc(doc(db, 'coupons', couponId), {
      active,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCouponAdmin(couponId: string): Promise<void> {
  const path = `coupons/${couponId}`;
  try {
    await deleteDoc(doc(db, 'coupons', couponId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
