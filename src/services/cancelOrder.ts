import {
  collection,
  doc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { db } from '../firebase';
import { planCancellation } from '../utils/cancelLogic';

const millis = (value: unknown) =>
  (value as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;

/** Cancels an order; wallet orders are refunded and their coupon released in one transaction. */
export async function cancelOrderWithRefund(orderId: string): Promise<void> {
  const orderRef = doc(db, 'orders', orderId);

  // Queries cannot run inside a client transaction, so find related documents first
  let siblingIds: string[] = [];
  let usageId = '';
  const first = await runTransaction(db, async (tx) => (await tx.get(orderRef)).data());
  if (!first) throw new Error('Order not found.');
  if (first.paymentMethod === 'wallet' && first.couponCode) {
    const [orders, usages] = await Promise.all([
      getDocs(query(collection(db, 'orders'), where('userId', '==', first.userId))),
      getDocs(query(collection(db, 'couponUsages'), where('userId', '==', first.userId))),
    ]);
    // Orders from one checkout share a coupon and creation time
    const group = orders.docs.filter(
      (d) =>
        d.data().couponCode === first.couponCode &&
        millis(d.data().createdAt) === millis(first.createdAt)
    );
    const groupIds = group.map((d) => d.id);
    siblingIds = groupIds.filter((id) => id !== orderId);
    usageId =
      usages.docs.find(
        (d) => d.data().couponCode === first.couponCode && groupIds.includes(d.data().orderId)
      )?.id ?? '';
  }

  await runTransaction(db, async (tx) => {
    const order = (await tx.get(orderRef)).data();
    if (!order) throw new Error('Order not found.');

    const userRef = doc(db, 'users', String(order.userId));
    const isWallet = order.paymentMethod === 'wallet';
    const refundReq = isWallet
      ? (await tx.get(doc(db, 'refundRequests', `ref_${orderId}`))).data()
      : undefined;
    const plan = planCancellation(order, refundReq?.status);
    const user = plan.refundBdt > 0 ? await tx.get(userRef) : undefined;

    // The coupon goes back only when no other item from the same checkout is still active
    let usageRef;
    let couponRef;
    let usedCount = 0;
    if (plan.releaseCoupon && usageId) {
      const siblings = await Promise.all(siblingIds.map((id) => tx.get(doc(db, 'orders', id))));
      if (siblings.every((s) => ['Cancelled', 'Failed'].includes(s.data()?.status))) {
        const ref = doc(db, 'couponUsages', usageId);
        if ((await tx.get(ref)).exists()) {
          usageRef = ref;
          const coupon = await tx.get(doc(db, 'coupons', String(order.couponCode)));
          if (coupon.exists()) {
            couponRef = coupon.ref;
            usedCount = Number(coupon.data().usedCount ?? 0);
          }
        }
      }
    }

    if (user) {
      if (!user.exists()) throw new Error('Customer wallet not found. Order was not cancelled.');
      const balance = Math.round((Number(user.data().walletBalance ?? 0) + plan.refundBdt) * 100) / 100;
      if (balance > 500000) {
        throw new Error('Refund would exceed the wallet limit. Order was not cancelled.');
      }
      tx.update(userRef, { walletBalance: balance, updatedAt: serverTimestamp() });
    }
    if (usageRef) tx.delete(usageRef);
    if (couponRef) {
      tx.update(couponRef, { usedCount: Math.max(0, usedCount - 1), updatedAt: serverTimestamp() });
    }
    tx.update(orderRef, {
      status: 'Cancelled',
      ...(plan.refundBdt > 0 ? { walletRefundedAt: serverTimestamp() } : {}),
      updatedAt: serverTimestamp(),
    });
  });
}
