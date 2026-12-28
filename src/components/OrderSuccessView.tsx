import { CheckCircle2, CreditCard, Receipt, ShoppingBag } from 'lucide-react';
import type { OrderRecord, PaymentMethodConfig } from '../types/store';
import {
  formatPaymentMethodLabel,
  type BillingDetails,
} from '../utils/checkoutLogic';
import { formatBdt } from '../utils/orderLogic';

interface OrderSuccessViewProps {
  orders: OrderRecord[];
  billing?: BillingDetails | null;
  paymentMethods?: PaymentMethodConfig[];
  onGoToOrders: () => void;
  onContinueShopping: () => void;
}

export function OrderSuccessView({
  orders,
  billing,
  paymentMethods,
  onGoToOrders,
  onContinueShopping,
}: OrderSuccessViewProps) {
  const totalReceiptPaid = orders.reduce((sum, ord) => sum + ord.amountBdt, 0);
  const primaryOrder = orders[0];

  return (
    <section
      aria-label="Order confirmation"
      data-testid="order-success-page"
      className="max-w-2xl mx-auto py-4 text-slate-100"
    >
      <div
        data-testid="checkout-confirmation"
        className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-6 sm:p-8 shadow-2xl space-y-6"
      >
        <div className="flex items-center gap-3 text-emerald-400">
          <div className="w-12 h-12 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-7 h-7" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
              Payment Submitted · Success
            </p>
            <h1 className="font-display text-2xl font-bold text-white">
              {orders.length} {orders.length === 1 ? 'Order' : 'Orders'} Placed
            </h1>
          </div>
        </div>

        <p className="text-sm text-slate-300">
          Your order has been saved with status{' '}
          <strong className="text-amber-300">Pending</strong> and queued for
          verification and automated top-up delivery.
        </p>

        {primaryOrder && (
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] rounded-xl p-4 text-xs">
            <div>
              <dt className="text-slate-400 uppercase tracking-wider font-semibold">
                Payment Method
              </dt>
              <dd className="mt-1 text-sm font-semibold text-white inline-flex items-center gap-1.5">
                <CreditCard
                  className="w-3.5 h-3.5 text-[var(--primary-accent-light)]"
                  aria-hidden="true"
                />
                <span>
                  {formatPaymentMethodLabel(
                    primaryOrder.paymentMethod,
                    paymentMethods
                  )}
                </span>
              </dd>
            </div>
            <div>
              <dt className="text-slate-400 uppercase tracking-wider font-semibold">
                Order Status
              </dt>
              <dd className="mt-1">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/15 border border-amber-500/30 text-amber-300">
                  {primaryOrder.status}
                </span>
              </dd>
            </div>
            {primaryOrder.senderNumber && (
              <div>
                <dt className="text-slate-400 uppercase tracking-wider font-semibold">
                  Sender Number
                </dt>
                <dd className="mt-1 font-mono-tabular text-sm font-semibold text-slate-100">
                  {primaryOrder.senderNumber}
                </dd>
              </div>
            )}
            {primaryOrder.trxId && (
              <div>
                <dt className="text-slate-400 uppercase tracking-wider font-semibold">
                  Transaction ID (TrxID)
                </dt>
                <dd className="mt-1 font-mono-tabular text-sm font-semibold text-emerald-300">
                  {primaryOrder.trxId}
                </dd>
              </div>
            )}
          </dl>
        )}

        {billing && (
          <div className="bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] rounded-xl p-4 text-xs space-y-1">
            <p className="font-semibold uppercase tracking-wider text-slate-400">
              Billing Summary
            </p>
            <p className="text-white font-semibold">
              {billing.name} ·{' '}
              <span className="font-mono-tabular">{billing.phone}</span>
            </p>
            <p className="text-slate-300">{billing.email}</p>
            <p className="text-slate-400">{billing.address}</p>
          </div>
        )}

        <div className="divide-y divide-slate-800 border-t border-b border-[var(--card-border-dark)]">
          {orders.map((ord) => (
            <div
              key={ord.id}
              className="py-3.5 flex items-center justify-between gap-4 text-sm"
            >
              <div className="min-w-0">
                <p className="font-mono-tabular text-xs font-semibold text-[var(--primary-accent-light)] inline-flex items-center gap-1">
                  <Receipt className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>#{ord.orderNumber}</span>
                </p>
                <p className="font-semibold text-white truncate">
                  {ord.productTitle} — {ord.packageLabel}
                </p>
                <p className="text-xs text-slate-400 font-mono-tabular truncate">
                  Target: {ord.playerUid}
                  {ord.zoneId ? ` (${ord.zoneId})` : ''}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="font-mono-tabular font-bold text-white">
                  {formatBdt(ord.amountBdt)}
                </p>
                <p className="text-[11px] font-semibold text-amber-300">
                  {ord.status}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-baseline justify-between text-sm">
          <span className="text-slate-400">Total Paid</span>
          <span className="font-mono-tabular text-xl font-bold text-white">
            {formatBdt(totalReceiptPaid)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onGoToOrders}
            data-testid="success-view-orders"
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4" aria-hidden="true" />
            <span>View My Orders</span>
          </button>
          <button
            type="button"
            onClick={onContinueShopping}
            data-testid="success-continue-shopping"
            className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold rounded-xl transition-colors cursor-pointer"
          >
            Continue Shopping
          </button>
        </div>
      </div>
    </section>
  );
}
