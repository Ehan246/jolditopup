import { useEffect, useState } from 'react';
import {
  Check,
  Headphones,
  LayoutList,
  Loader2,
  MessageSquare,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import type {
  FooterLink,
  FooterSettings,
  SupportSettings,
  SupportTicket,
  TicketStatus,
} from '../../types/store';
import {
  DEFAULT_FOOTER_SETTINGS,
  DEFAULT_SUPPORT_SETTINGS,
  validateAdminTicketReply,
  validateFooterSettingsInput,
  validateSupportSettingsInput,
} from '../../utils/adminLogic';

interface AdminSupportFooterSectionProps {
  footer?: FooterSettings;
  support?: SupportSettings;
  tickets: SupportTicket[];
  onSaveFooter: (next: FooterSettings) => Promise<void>;
  onSaveSupport: (next: SupportSettings) => Promise<void>;
  onReplyTicket: (
    ticketId: string,
    status: TicketStatus,
    adminReply: string
  ) => Promise<void>;
  onNotifyToast?: (message: string) => void;
}

export function AdminSupportFooterSection({
  footer,
  support,
  tickets,
  onSaveFooter,
  onSaveSupport,
  onReplyTicket,
  onNotifyToast,
}: AdminSupportFooterSectionProps) {
  // Footer Management state
  const [footerForm, setFooterForm] = useState<FooterSettings>(
    footer ?? DEFAULT_FOOTER_SETTINGS
  );
  const [savingFooter, setSavingFooter] = useState<boolean>(false);
  const [footerMsg, setFooterMsg] = useState<string | null>(null);
  const [footerErr, setFooterErr] = useState<string | null>(null);

  // Support Contact & Ticket Options state
  const [supportForm, setSupportForm] = useState<SupportSettings>(
    support ?? DEFAULT_SUPPORT_SETTINGS
  );
  const [newCategoryInput, setNewCategoryInput] = useState<string>('');
  const [savingSupport, setSavingSupport] = useState<boolean>(false);
  const [supportMsg, setSupportMsg] = useState<string | null>(null);
  const [supportErr, setSupportErr] = useState<string | null>(null);

  // Support Ticket Inbox state
  const [ticketFilter, setTicketFilter] = useState<'all' | TicketStatus>('all');
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(
    tickets[0]?.id ?? null
  );
  const [replyText, setReplyText] = useState<string>('');
  const [replyStatus, setReplyStatus] = useState<TicketStatus>('Resolved');
  const [savingReply, setSavingReply] = useState<boolean>(false);
  const [replyMsg, setReplyMsg] = useState<string | null>(null);
  const [replyErr, setReplyErr] = useState<string | null>(null);

  useEffect(() => {
    if (footer) setFooterForm(footer);
  }, [footer]);

  useEffect(() => {
    if (support) setSupportForm(support);
  }, [support]);

  const filteredTickets = tickets.filter(
    (t) => ticketFilter === 'all' || t.status === ticketFilter
  );

  const selectedTicket =
    tickets.find((t) => t.id === selectedTicketId) ?? filteredTickets[0] ?? null;

  useEffect(() => {
    if (selectedTicket) {
      setReplyText(selectedTicket.adminReply ?? '');
      setReplyStatus(
        selectedTicket.status === 'Open' ? 'In Review' : selectedTicket.status
      );
      setReplyMsg(null);
      setReplyErr(null);
    }
  }, [selectedTicket?.id]);

  const updateFooterLink = (
    group: 'popularLinks' | 'supportLinks',
    idx: number,
    field: keyof FooterLink,
    value: string
  ) => {
    setFooterForm((prev) => ({
      ...prev,
      [group]: prev[group].map((item, i) =>
        i === idx ? { ...item, [field]: value } : item
      ),
    }));
  };

  const addFooterLink = (group: 'popularLinks' | 'supportLinks') => {
    const prefix = group === 'popularLinks' ? 'pop' : 'sup';
    setFooterForm((prev) => ({
      ...prev,
      [group]: [
        ...prev[group],
        {
          id: `${prefix}-${Date.now()}`,
          label: 'New Link',
          target: group === 'popularLinks' ? 'ff-diamond-bd' : 'support',
        },
      ],
    }));
  };

  const removeFooterLink = (
    group: 'popularLinks' | 'supportLinks',
    idx: number
  ) => {
    setFooterForm((prev) => ({
      ...prev,
      [group]: prev[group].filter((_, i) => i !== idx),
    }));
  };

  const handleSaveFooterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFooterMsg(null);
    setFooterErr(null);

    const check = validateFooterSettingsInput(footerForm);
    if (!check.valid) {
      setFooterErr(check.error ?? 'Check footer fields.');
      return;
    }

    setSavingFooter(true);
    try {
      await onSaveFooter(footerForm);
      const msg = 'Dynamic footer settings saved to Realtime Database (settings/footer).';
      setFooterMsg(msg);
      onNotifyToast?.(msg);
    } catch (err) {
      setFooterErr(
        err instanceof Error ? err.message : 'Unable to save footer settings.'
      );
    } finally {
      setSavingFooter(false);
    }
  };

  const handleAddTicketCategory = () => {
    const clean = newCategoryInput.trim().slice(0, 50);
    if (clean.length < 2) return;
    if (supportForm.ticketCategories.includes(clean)) {
      setNewCategoryInput('');
      return;
    }
    setSupportForm((prev) => ({
      ...prev,
      ticketCategories: [...prev.ticketCategories, clean].slice(0, 10),
    }));
    setNewCategoryInput('');
  };

  const handleRemoveTicketCategory = (cat: string) => {
    setSupportForm((prev) => ({
      ...prev,
      ticketCategories: prev.ticketCategories.filter((c) => c !== cat),
    }));
  };

  const handleSaveSupportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSupportMsg(null);
    setSupportErr(null);

    const check = validateSupportSettingsInput(supportForm);
    if (!check.valid) {
      setSupportErr(check.error ?? 'Check support settings.');
      return;
    }

    setSavingSupport(true);
    try {
      await onSaveSupport(supportForm);
      const msg = 'Support channels and ticket options saved live.';
      setSupportMsg(msg);
      onNotifyToast?.(msg);
    } catch (err) {
      setSupportErr(
        err instanceof Error ? err.message : 'Unable to save support settings.'
      );
    } finally {
      setSavingSupport(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket) return;
    setReplyMsg(null);
    setReplyErr(null);

    const check = validateAdminTicketReply(replyText);
    if (!check.valid) {
      setReplyErr(check.error ?? 'Enter a reply.');
      return;
    }

    setSavingReply(true);
    try {
      await onReplyTicket(selectedTicket.id, replyStatus, replyText.trim());
      const msg = `Reply saved on Ticket #${selectedTicket.ticketNumber}.`;
      setReplyMsg(msg);
      onNotifyToast?.(msg);
    } catch (err) {
      setReplyErr(
        err instanceof Error ? err.message : 'Unable to save ticket reply.'
      );
    } finally {
      setSavingReply(false);
    }
  };

  return (
    <section aria-label="Support and Footer Settings" className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Support &amp; Footer Settings
        </h1>
        <p className="mt-0.5 text-sm text-slate-600">
          Edit dynamic homepage footer content, helpline details, support channels, ticket categories, and respond to customer tickets.
        </p>
      </div>

      {/* 1. Dynamic Footer Management */}
      <form
        onSubmit={handleSaveFooterSubmit}
        className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl p-5 sm:p-6 space-y-5 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-lg bg-[var(--primary-light)] text-[var(--primary-text)] flex items-center justify-center">
              <LayoutList className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Dynamic Footer Management
              </h2>
              <p className="text-xs text-slate-500">
                Stored in Realtime Database at <code className="font-mono-tabular">settings/footer</code> and synced to the storefront footer.
              </p>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingFooter}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] disabled:opacity-60 text-white text-xs font-semibold rounded-lg cursor-pointer shadow-xs"
          >
            {savingFooter ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{savingFooter ? 'Saving Footer...' : 'Save Footer'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="footer-site-desc"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Site Description
            </label>
            <textarea
              id="footer-site-desc"
              rows={3}
              value={footerForm.siteDescription}
              onChange={(e) =>
                setFooterForm((prev) => ({
                  ...prev,
                  siteDescription: e.target.value,
                }))
              }
              maxLength={500}
              className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
            />
          </div>

          <div className="space-y-3">
            <div>
              <label
                htmlFor="footer-bangla-note"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Support Note (Bangla / Secondary Line)
              </label>
              <input
                id="footer-bangla-note"
                type="text"
                value={footerForm.banglaNote}
                onChange={(e) =>
                  setFooterForm((prev) => ({
                    ...prev,
                    banglaNote: e.target.value,
                  }))
                }
                maxLength={300}
                className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
            </div>

            <div>
              <label
                htmlFor="footer-copyright"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Copyright Text
              </label>
              <input
                id="footer-copyright"
                type="text"
                value={footerForm.copyrightText}
                onChange={(e) =>
                  setFooterForm((prev) => ({
                    ...prev,
                    copyrightText: e.target.value,
                  }))
                }
                maxLength={140}
                className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="footer-helpline-number"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Helpline Number
            </label>
            <input
              id="footer-helpline-number"
              type="text"
              value={footerForm.helplineNumber}
              onChange={(e) =>
                setFooterForm((prev) => ({
                  ...prev,
                  helplineNumber: e.target.value,
                }))
              }
              placeholder="e.g. +880 1700-000000"
              maxLength={60}
              className="w-full px-3.5 py-2 text-sm font-mono-tabular bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
            />
          </div>

          <div>
            <label
              htmlFor="footer-helpline-time"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Helpline Hours &amp; Payment Note
            </label>
            <input
              id="footer-helpline-time"
              type="text"
              value={footerForm.helplineTime}
              onChange={(e) =>
                setFooterForm((prev) => ({
                  ...prev,
                  helplineTime: e.target.value,
                }))
              }
              placeholder="e.g. 9:00 AM – 12:00 AM · bKash / Nagad / Rocket / Upay"
              maxLength={120}
              className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
            />
          </div>
        </div>

        {/* Popular Top-Ups Links & Support Links */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Popular Top-Ups Links */}
          <div className="p-4 rounded-xl border border-[var(--card-border)] bg-[var(--surface-subtle)]/70 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Popular Top-Ups Links
              </h3>
              <button
                type="button"
                onClick={() => addFooterLink('popularLinks')}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-[var(--card-bg)] border border-slate-300 hover:border-[var(--primary-color)] text-xs font-semibold text-[var(--primary-text)] rounded-md cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Link</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              Target can be a product ID (e.g. <code className="font-mono-tabular">ff-diamond-bd</code>) or full <code className="font-mono-tabular">https://</code> URL.
            </p>
            <div className="space-y-2">
              {footerForm.popularLinks.map((link, idx) => (
                <div key={link.id} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={link.label}
                    onChange={(e) =>
                      updateFooterLink('popularLinks', idx, 'label', e.target.value)
                    }
                    aria-label={`Popular link ${idx + 1} label`}
                    placeholder="Label"
                    className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                  <input
                    type="text"
                    value={link.target}
                    onChange={(e) =>
                      updateFooterLink('popularLinks', idx, 'target', e.target.value)
                    }
                    aria-label={`Popular link ${idx + 1} target`}
                    placeholder="Product ID or URL"
                    className="w-36 sm:w-40 px-2.5 py-1.5 text-xs font-mono-tabular bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                  <button
                    type="button"
                    onClick={() => removeFooterLink('popularLinks', idx)}
                    aria-label={`Remove ${link.label}`}
                    className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Support & Account Links */}
          <div className="p-4 rounded-xl border border-[var(--card-border)] bg-[var(--surface-subtle)]/70 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Support &amp; Account Links
              </h3>
              <button
                type="button"
                onClick={() => addFooterLink('supportLinks')}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-[var(--card-bg)] border border-slate-300 hover:border-[var(--primary-color)] text-xs font-semibold text-[var(--primary-text)] rounded-md cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Link</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              Target can be a view (<code className="font-mono-tabular">profile</code>, <code className="font-mono-tabular">orders</code>, <code className="font-mono-tabular">wallet</code>, <code className="font-mono-tabular">support</code>) or URL.
            </p>
            <div className="space-y-2">
              {footerForm.supportLinks.map((link, idx) => (
                <div key={link.id} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={link.label}
                    onChange={(e) =>
                      updateFooterLink('supportLinks', idx, 'label', e.target.value)
                    }
                    aria-label={`Support link ${idx + 1} label`}
                    placeholder="Label"
                    className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                  <input
                    type="text"
                    value={link.target}
                    onChange={(e) =>
                      updateFooterLink('supportLinks', idx, 'target', e.target.value)
                    }
                    aria-label={`Support link ${idx + 1} target`}
                    placeholder="View or URL"
                    className="w-36 sm:w-40 px-2.5 py-1.5 text-xs font-mono-tabular bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                  <button
                    type="button"
                    onClick={() => removeFooterLink('supportLinks', idx)}
                    aria-label={`Remove ${link.label}`}
                    className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {footerErr && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700"
          >
            {footerErr}
          </div>
        )}

        {footerMsg && (
          <div
            role="status"
            className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-center gap-2"
          >
            <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{footerMsg}</span>
          </div>
        )}
      </form>

      {/* 2. Support Channels & Ticket Options */}
      <form
        onSubmit={handleSaveSupportSubmit}
        className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl p-5 sm:p-6 space-y-5 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <Headphones className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Support Channels &amp; Ticket Options
              </h2>
              <p className="text-xs text-slate-500">
                Configure WhatsApp, Telegram, Email, and customer ticket categories in <code className="font-mono-tabular">settings/support</code>.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={supportForm.ticketsEnabled}
                onChange={(e) =>
                  setSupportForm((prev) => ({
                    ...prev,
                    ticketsEnabled: e.target.checked,
                  }))
                }
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-200 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[var(--primary-color)]"></div>
              <span className="ml-2 text-xs font-bold text-slate-700">
                {supportForm.ticketsEnabled ? 'Tickets ON' : 'Tickets OFF'}
              </span>
            </label>

            <button
              type="submit"
              disabled={savingSupport}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] disabled:opacity-60 text-white text-xs font-semibold rounded-lg cursor-pointer shadow-xs"
            >
              {savingSupport ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{savingSupport ? 'Saving...' : 'Save Support Options'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div>
            <label
              htmlFor="sup-whatsapp"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              WhatsApp Number (Floating Chat Button)
            </label>
            <input
              id="sup-whatsapp"
              type="text"
              value={supportForm.whatsappNumber}
              onChange={(e) =>
                setSupportForm((prev) => ({
                  ...prev,
                  whatsappNumber: e.target.value,
                }))
              }
              placeholder="8801700000000"
              className="w-full px-3 py-2 text-sm font-mono-tabular bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Saved to <code className="font-mono-tabular">settings/support/whatsapp</code>. Leave blank to hide.
            </p>
          </div>

          <div>
            <label
              htmlFor="sup-whatsapp-hours"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              WhatsApp Active Hours
            </label>
            <input
              id="sup-whatsapp-hours"
              type="text"
              value={supportForm.whatsappHours}
              onChange={(e) =>
                setSupportForm((prev) => ({
                  ...prev,
                  whatsappHours: e.target.value,
                }))
              }
              placeholder="9:00 AM – 12:00 AM"
              className="w-full px-3 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
            />
          </div>

          <div>
            <label
              htmlFor="sup-telegram"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Telegram Channel URL
            </label>
            <input
              id="sup-telegram"
              type="text"
              value={supportForm.telegramUrl}
              onChange={(e) =>
                setSupportForm((prev) => ({
                  ...prev,
                  telegramUrl: e.target.value,
                }))
              }
              placeholder="https://t.me/jolditopup"
              className="w-full px-3 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
            />
          </div>

          <div>
            <label
              htmlFor="sup-email"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Official Support Email
            </label>
            <input
              id="sup-email"
              type="email"
              value={supportForm.supportEmail}
              onChange={(e) =>
                setSupportForm((prev) => ({
                  ...prev,
                  supportEmail: e.target.value,
                }))
              }
              placeholder="service@jolditopup.com"
              className="w-full px-3 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
            />
          </div>
        </div>

        {/* Ticket Categories Manager */}
        <div className="p-4 rounded-xl border border-[var(--card-border)] bg-[var(--surface-subtle)]/70 space-y-3">
          <p className="text-xs font-bold text-slate-800">
            Support Ticket Categories
          </p>
          <div className="flex flex-wrap gap-2">
            {supportForm.ticketCategories.map((cat) => (
              <span
                key={cat}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--card-bg)] border border-slate-300 text-xs font-semibold text-slate-800"
              >
                <span>{cat}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveTicketCategory(cat)}
                  aria-label={`Remove ${cat}`}
                  className="text-rose-600 hover:text-rose-800 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>
          <div className="flex gap-2 max-w-sm">
            <input
              type="text"
              value={newCategoryInput}
              onChange={(e) => setNewCategoryInput(e.target.value)}
              placeholder="Add category (e.g. Refund Help)"
              maxLength={50}
              className="flex-1 px-3 py-1.5 text-xs bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
            />
            <button
              type="button"
              onClick={handleAddTicketCategory}
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add</span>
            </button>
          </div>
        </div>

        {supportErr && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700"
          >
            {supportErr}
          </div>
        )}

        {supportMsg && (
          <div
            role="status"
            className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-center gap-2"
          >
            <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{supportMsg}</span>
          </div>
        )}
      </form>

      {/* 3. Support Ticket Inbox */}
      <div className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl p-5 sm:p-6 space-y-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-lg bg-sky-50 text-sky-700 flex items-center justify-center">
              <MessageSquare className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Support Ticket Inbox ({tickets.length})
              </h2>
              <p className="text-xs text-slate-500">
                Read customer messages and post official admin replies.
              </p>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Filter support tickets"
            className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg"
          >
            {(['all', 'Open', 'In Review', 'Resolved'] as const).map((st) => {
              const active = ticketFilter === st;
              return (
                <button
                  key={st}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTicketFilter(st)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                    active
                      ? 'bg-[var(--card-bg)] text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st === 'all' ? 'All' : st}
                </button>
              );
            })}
          </div>
        </div>

        {filteredTickets.length === 0 ? (
          <p className="text-sm text-slate-500 py-4 text-center">
            No support tickets in this view.
          </p>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <ul className="lg:col-span-5 divide-y divide-slate-100 border border-[var(--card-border)] rounded-xl overflow-hidden max-h-[420px] overflow-y-auto">
              {filteredTickets.map((tkt) => {
                const isSelected = selectedTicket?.id === tkt.id;
                return (
                  <li key={tkt.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedTicketId(tkt.id)}
                      className={`w-full text-left p-3.5 transition-colors cursor-pointer ${
                        isSelected ? 'bg-[var(--primary-light)]' : 'bg-[var(--card-bg)] hover:bg-[var(--surface-subtle)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-tabular text-[11px] font-bold text-slate-500">
                          #{tkt.ticketNumber} · {tkt.category}
                        </span>
                        <span
                          className={`text-[11px] font-semibold ${
                            tkt.status === 'Resolved'
                              ? 'text-emerald-700'
                              : tkt.status === 'In Review'
                                ? 'text-amber-700'
                                : 'text-[var(--primary-text)]'
                          }`}
                        >
                          {tkt.status}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-semibold text-slate-900 line-clamp-1">
                        {tkt.subject}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {tkt.userName} ({tkt.userEmail})
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>

            {selectedTicket && (
              <form
                onSubmit={handleSendReply}
                className="lg:col-span-7 border border-[var(--card-border)] rounded-xl p-4 sm:p-5 space-y-4 bg-[var(--surface-subtle)]/50"
              >
                <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-[var(--card-border)]">
                  <div>
                    <p className="font-mono-tabular text-xs font-bold text-slate-500">
                      #{selectedTicket.ticketNumber} · {selectedTicket.category}
                      {selectedTicket.orderNumber
                        ? ` · Order #${selectedTicket.orderNumber}`
                        : ''}
                    </p>
                    <h3 className="font-display text-base font-bold text-slate-900 mt-0.5">
                      {selectedTicket.subject}
                    </h3>
                    <p className="text-xs text-slate-600">
                      From: {selectedTicket.userName} ({selectedTicket.userEmail})
                    </p>
                  </div>
                </div>

                <div className="bg-[var(--card-bg)] border border-[var(--card-border)] rounded-lg p-3.5 text-sm text-slate-700 whitespace-pre-wrap">
                  {selectedTicket.message}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label
                      htmlFor="ticket-reply-status"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Ticket Status
                    </label>
                    <select
                      id="ticket-reply-status"
                      value={replyStatus}
                      onChange={(e) =>
                        setReplyStatus(e.target.value as TicketStatus)
                      }
                      className="w-full px-3 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                    >
                      <option value="Open">Open</option>
                      <option value="In Review">In Review</option>
                      <option value="Resolved">Resolved</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="ticket-admin-reply"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Admin Reply (visible to user in Support Center)
                  </label>
                  <textarea
                    id="ticket-admin-reply"
                    rows={3}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Write a clear update or resolution for this user..."
                    maxLength={1000}
                    className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                </div>

                {replyErr && (
                  <div
                    role="alert"
                    className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700"
                  >
                    {replyErr}
                  </div>
                )}

                {replyMsg && (
                  <div
                    role="status"
                    className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800"
                  >
                    {replyMsg}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={savingReply}
                  className="px-4 py-2 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] disabled:opacity-60 text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  {savingReply ? 'Saving Reply...' : 'Send Reply & Update Status'}
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
