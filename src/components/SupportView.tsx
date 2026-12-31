import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Lock,
  Mail,
  MessageCircle,
  Send,
  Ticket,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { submitSupportTicket } from '../services/storeService';
import type {
  OrderRecord,
  SupportSettings,
  SupportTicket,
  TicketCategory,
  UserProfile,
} from '../types/store';
import { DEFAULT_SUPPORT_SETTINGS } from '../utils/adminLogic';
import { validateSupportTicket } from '../utils/dashboardLogic';

interface SupportViewProps {
  user: User | null;
  profile: UserProfile;
  orders: OrderRecord[];
  tickets: SupportTicket[];
  ticketsLoading: boolean;
  supportSettings?: SupportSettings;
  onTicketSubmitted: (ticket: SupportTicket) => void;
}

const FAQS = [
  {
    q: 'How fast does Free Fire Diamond or PUBG UC arrive?',
    a: 'Automated Player UID orders complete within 10–15 seconds 24 hours a day. Manual subscription invites (like ChatGPT Plus or Canva Pro) take 5–15 minutes.',
  },
  {
    q: 'What if I entered the wrong Player UID?',
    a: 'Once a diamond order is delivered to a valid UID, it cannot be reversed by the game server. Always double-check your numeric UID before submitting.',
  },
  {
    q: 'How do I pay using bKash, Nagad, Rocket, or Upay?',
    a: 'Select your preferred mobile wallet on the order or Add Money page, send the exact BDT amount to the listed number, and enter your Sender Number and Transaction ID (TrxID).',
  },
  {
    q: 'Why should I use Joldi Wallet?',
    a: 'Funding your Joldi Wallet once lets you place multiple orders with one tap without re-entering TrxIDs every time.',
  },
];

export function SupportView({
  user,
  profile,
  orders,
  tickets,
  ticketsLoading,
  supportSettings,
  onTicketSubmitted,
}: SupportViewProps) {
  const cfg = supportSettings ?? DEFAULT_SUPPORT_SETTINGS;
  const ticketCategories =
    cfg.ticketCategories.length > 0
      ? cfg.ticketCategories
      : DEFAULT_SUPPORT_SETTINGS.ticketCategories;

  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const [category, setCategory] = useState<TicketCategory>(
    ticketCategories[0] ?? 'Order Issue'
  );
  const [orderNumber, setOrderNumber] = useState<string>('');
  const [subject, setSubject] = useState<string>('');
  const [message, setMessage] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!ticketCategories.includes(category)) {
      setCategory(ticketCategories[0] ?? 'Order Issue');
    }
  }, [ticketCategories, category]);

  if (!user) {
    return (
      <section
        aria-label="Account sign in required"
        className="max-w-md mx-auto my-12 p-8 bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl text-center space-y-3 shadow-xl"
      >
        <div className="w-12 h-12 mx-auto rounded-full theme-badge-soft border flex items-center justify-center">
          <Lock className="w-6 h-6" aria-hidden="true" />
        </div>
        <h2 className="text-xl font-bold text-white">Sign in required</h2>
        <p className="text-sm text-slate-400">
          Please sign in to access your dashboard.
        </p>
      </section>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const check = validateSupportTicket(subject, message, orderNumber);
    if (!check.valid) {
      setErrorMsg(check.error ?? 'Check your support ticket details.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await submitSupportTicket({
        user,
        userName: profile.displayName,
        userEmail: profile.email,
        category,
        orderNumber,
        subject,
        message,
      });
      onTicketSubmitted(created);
      setSuccessMsg(
        `Ticket #${created.ticketNumber} submitted. Admin will reply shortly.`
      );
      setSubject('');
      setMessage('');
      setOrderNumber('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to submit support ticket.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section aria-label="Customer Support" className="space-y-8">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
          Support Center
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Create a support ticket for fast admin review or message us directly on WhatsApp &amp; Telegram.
        </p>
      </div>

      {/* Create Ticket + My Tickets */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {cfg.ticketsEnabled ? (
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-7 bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-5 sm:p-6 space-y-4"
          >
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                Create Support Ticket
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Include your Order ID or TrxID so admin can verify and resolve it quickly.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="ticket-category-select"
                  className="block text-sm font-medium text-slate-200 mb-1.5"
                >
                  Issue Category
                </label>
                <select
                  id="ticket-category-select"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as TicketCategory)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] text-white rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                >
                  {ticketCategories.map((cat) => (
                    <option key={cat} value={cat} className="bg-slate-900 text-white">
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="ticket-order-input"
                  className="block text-sm font-medium text-slate-200 mb-1.5"
                >
                  Order ID (Optional)
                </label>
                <input
                  id="ticket-order-input"
                  type="text"
                  list="recent-order-numbers"
                  value={orderNumber}
                  onChange={(e) => setOrderNumber(e.target.value)}
                  placeholder="e.g. JT-AB12CD"
                  maxLength={32}
                  className="w-full px-3.5 py-2.5 text-sm font-mono-tabular bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] text-white placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                />
                {orders.length > 0 && (
                  <datalist id="recent-order-numbers">
                    {orders.slice(0, 10).map((ord) => (
                      <option key={ord.id} value={ord.orderNumber}>
                        {ord.productTitle} ({ord.playerUid})
                      </option>
                    ))}
                  </datalist>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="ticket-subject-input"
                className="block text-sm font-medium text-slate-200 mb-1.5"
              >
                Subject
              </label>
              <input
                id="ticket-subject-input"
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Diamonds delayed on Free Fire order"
                maxLength={120}
                className="w-full px-3.5 py-2.5 text-sm bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] text-white placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
            </div>

            <div>
              <label
                htmlFor="ticket-message-input"
                className="block text-sm font-medium text-slate-200 mb-1.5"
              >
                Describe Your Issue
              </label>
              <textarea
                id="ticket-message-input"
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Share your Player UID, bKash/Nagad TrxID, or details..."
                maxLength={1000}
                className="w-full px-3.5 py-2.5 text-sm bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] text-white placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-rose-500/15 border border-rose-500/35 text-xs font-medium text-rose-200"
              >
                {errorMsg}
              </div>
            )}

            {successMsg && (
              <div
                role="status"
                className="p-3 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-xs font-medium text-emerald-200 flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-300" aria-hidden="true" />
                <span>{successMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full sm:w-auto px-5 py-2.5 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] disabled:opacity-60 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
            >
              {submitting ? 'Submitting Ticket...' : 'Submit Support Ticket'}
            </button>
          </form>
        ) : (
          <div className="lg:col-span-7 bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-6 space-y-2">
            <h2 className="font-display text-xl font-bold text-white">
              Ticket Submissions Temporarily Paused
            </h2>
            <p className="text-sm text-slate-400">
              Please reach our support team directly via WhatsApp, Telegram, or Email below for immediate assistance.
            </p>
          </div>
        )}

        <div className="lg:col-span-5 bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-white">
              My Support Tickets
            </h2>
            <Ticket className="w-4 h-4 text-[var(--primary-accent-light)] shrink-0" aria-hidden="true" />
          </div>

          {ticketsLoading ? (
            <p className="text-sm text-slate-400">Loading your tickets...</p>
          ) : tickets.length === 0 ? (
            <p className="text-sm text-slate-400">
              No support tickets yet. Submit a ticket on the left if you need help with an order or deposit.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--card-border-dark)]/60">
              {tickets.map((tkt) => {
                const statusColor =
                  tkt.status === 'Resolved'
                    ? 'text-emerald-300'
                    : tkt.status === 'In Review'
                      ? 'text-amber-300'
                      : 'text-[var(--primary-accent-light)]';
                return (
                  <li key={tkt.id} className="py-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-tabular text-xs font-bold text-slate-400">
                        #{tkt.ticketNumber} · {tkt.category}
                      </span>
                      <span className={`text-xs font-semibold ${statusColor}`}>
                        {tkt.status}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-white">
                      {tkt.subject}
                    </p>
                    <p className="text-xs text-slate-300 line-clamp-2">
                      {tkt.message}
                    </p>
                    {tkt.orderNumber && (
                      <p className="text-[11px] font-mono-tabular text-slate-400">
                        Order Ref: #{tkt.orderNumber}
                      </p>
                    )}
                    {tkt.adminReply && (
                      <div className="mt-2 p-2.5 rounded-lg bg-[var(--page-bg-dark)] border border-[var(--primary-border)]/40 text-xs text-slate-200">
                        <p className="font-semibold text-[var(--primary-accent-light)]">
                          Admin Reply:
                        </p>
                        <p className="mt-0.5 text-slate-300 whitespace-pre-wrap">
                          {tkt.adminReply}
                        </p>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Contact Admin Channels */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {cfg.whatsappNumber.replace(/[^\d]/g, '') && (
        <a
          href={`https://wa.me/${cfg.whatsappNumber.replace(/[^\d]/g, '')}`}
          target="_blank"
          rel="noopener noreferrer"
          className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark hover:border-emerald-400/70 rounded-2xl p-6 transition-colors flex flex-col justify-between gap-4"
        >
          <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 flex items-center justify-center">
            <MessageCircle className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-400">
              {cfg.whatsappHours || '9:00 AM – 12:00 AM'}
            </p>
            <h2 className="mt-1 font-display text-lg font-bold text-white">
              WhatsApp Support
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Instant live chat with admin for order status, UID issues, or deposit help.
            </p>
          </div>
        </a>
        )}

        <a
          href={cfg.telegramUrl || 'https://t.me/jolditopup'}
          target="_blank"
          rel="noopener noreferrer"
          className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark hover:border-sky-400/70 rounded-2xl p-6 transition-colors flex flex-col justify-between gap-4"
        >
          <div className="w-11 h-11 rounded-xl bg-sky-500/15 border border-sky-500/35 text-sky-300 flex items-center justify-center">
            <Send className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-400">24/7 Updates &amp; Offers</p>
            <h2 className="mt-1 font-display text-lg font-bold text-white">
              Telegram Channel
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Join our Telegram community for discount drops and support updates.
            </p>
          </div>
        </a>

        <a
          href={`mailto:${cfg.supportEmail || 'service@jolditopup.com'}`}
          className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark hover:border-[var(--primary-accent-light)] rounded-2xl p-6 transition-colors flex flex-col justify-between gap-4"
        >
          <div className="w-11 h-11 rounded-xl theme-badge-soft border flex items-center justify-center">
            <Mail className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-400">Official Email</p>
            <h2 className="mt-1 font-display text-lg font-bold text-white break-all">
              {cfg.supportEmail || 'service@jolditopup.com'}
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              For business inquiries, reseller pricing, and billing verification.
            </p>
          </div>
        </a>
      </div>

      {/* FAQ */}
      <div className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-5 sm:p-6">
        <h2 className="font-display text-xl font-bold text-white mb-4">
          Frequently Asked Questions
        </h2>
        <div className="divide-y divide-[var(--card-border-dark)]/60">
          {FAQS.map((item, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div key={idx} className="py-3.5">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIdx(isOpen ? null : idx)}
                  className="w-full flex items-center justify-between gap-4 text-left font-semibold text-sm sm:text-base text-white cursor-pointer"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
                {isOpen && (
                  <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                    {item.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
