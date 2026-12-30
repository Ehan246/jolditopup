export interface CancelPlan {
  refundBdt: number;
  releaseCoupon: boolean;
}

/** Money and coupons are returned only the first time a wallet order is cancelled. */
export function planCancellation(
  order: {
    status?: unknown;
    paymentMethod?: unknown;
    amountBdt?: unknown;
    couponCode?: unknown;
    walletRefundedAt?: unknown;
  },
  refundRequestStatus?: unknown
): CancelPlan {
  const isFirstWalletCancel = order.paymentMethod === 'wallet' && order.status !== 'Cancelled';
  const amount = Number(order.amountBdt);
  const alreadyRefunded = Boolean(order.walletRefundedAt) || refundRequestStatus === 'Approved';
  return {
    refundBdt: isFirstWalletCancel && !alreadyRefunded && amount > 0 ? amount : 0,
    releaseCoupon: isFirstWalletCancel && Boolean(order.couponCode),
  };
}
