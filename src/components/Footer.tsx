import { Facebook, MessageCircle, Send } from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  FooterLink,
  FooterSettings,
  GeneralSettings,
} from '../types/store';
import {
  DEFAULT_FOOTER_SETTINGS,
  DEFAULT_GENERAL_SETTINGS,
  isSafeHttpOrRelativeUrl,
} from '../utils/adminLogic';
import type { AppView } from './Navbar';

interface FooterProps {
  onNavigate: (view: AppView) => void;
  onSelectProduct: (productId: string) => void;
  user?: User | null;
  onRequestSignIn?: (notice?: string) => void;
  footer?: FooterSettings;
  general?: GeneralSettings;
  siteTitle?: string;
  logoUrl?: string;
  faviconUrl?: string;
}

const USEFUL_POLICY_LINKS: { view: 'terms' | 'refund' | 'privacy' | 'about'; href: string; label: string }[] = [
  { view: 'terms', href: '/terms', label: 'Terms & Conditions' },
  { view: 'refund', href: '/refund', label: 'Returns & Refund' },
  { view: 'privacy', href: '/privacy', label: 'Privacy Policy' },
  { view: 'about', href: '/about', label: 'About' },
];

const APP_VIEW_TARGETS = new Set<AppView>([
  'home',
  'cart',
  'profile',
  'orders',
  'wallet',
  'support',
  'terms',
  'refund',
  'privacy',
  'about',
]);

export function Footer({
  onNavigate,
  onSelectProduct,
  user,
  onRequestSignIn,
  footer,
  general,
  siteTitle,
  logoUrl,
  faviconUrl,
}: FooterProps) {
  const data = footer ?? DEFAULT_FOOTER_SETTINGS;
  const social = general ?? DEFAULT_GENERAL_SETTINGS;
  const brandName =
    (siteTitle || '').split(/[—|–]/)[0]?.trim() || 'JoldiTopUp';
  const brandIcon = logoUrl || faviconUrl;

  const fbUrl =
    social.facebookUrl?.trim() && isSafeHttpOrRelativeUrl(social.facebookUrl, false)
      ? social.facebookUrl.trim()
      : '';
  const waDigits = (social.whatsappNumber || '').replace(/[^\d]/g, '');
  const tgUrl =
    social.telegramUrl?.trim() && isSafeHttpOrRelativeUrl(social.telegramUrl, false)
      ? social.telegramUrl.trim()
      : '';

  const renderFooterLink = (link: FooterLink) => {
    const target = link.target.trim();
    if (!isSafeHttpOrRelativeUrl(target, true)) {
      return null;
    }

    if (/^https?:\/\//i.test(target) && isSafeHttpOrRelativeUrl(target, false)) {
      return (
        <a
          href={target}
          target="_blank"
          rel="noopener noreferrer"
          className="text-slate-400 hover:text-white transition-colors"
        >
          {link.label}
        </a>
      );
    }

    if (target.startsWith('#')) {
      return (
        <a
          href={target}
          className="text-slate-400 hover:text-white transition-colors"
        >
          {link.label}
        </a>
      );
    }

    if (APP_VIEW_TARGETS.has(target as AppView)) {
      const viewTarget = target as AppView;
      const isDashboardTarget =
        viewTarget === 'profile' ||
        viewTarget === 'orders' ||
        viewTarget === 'wallet' ||
        viewTarget === 'support';

      return (
        <button
          type="button"
          onClick={() => {
            if (isDashboardTarget && !user) {
              if (onRequestSignIn) {
                onRequestSignIn('Please sign in to access your dashboard.');
              } else {
                onNavigate(viewTarget);
              }
              return;
            }
            onNavigate(viewTarget);
          }}
          className="text-slate-400 hover:text-white transition-colors cursor-pointer text-left"
        >
          {link.label}
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={() => onSelectProduct(target.replace(/^\/+/, ''))}
        className="text-slate-400 hover:text-white transition-colors cursor-pointer text-left"
      >
        {link.label}
      </button>
    );
  };

  const helplineLine = [data.helplineNumber, data.helplineTime]
    .map((s) => s.trim())
    .filter(Boolean)
    .join(' · ');

  return (
    <footer className="relative z-10 bg-[var(--footer-bg)] text-slate-300 mt-16 border-t border-[var(--footer-border)] glass-footer">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
        <div>
          <div className="flex items-center gap-2.5">
            {brandIcon && (
              <img
                src={brandIcon}
                alt=""
                aria-hidden="true"
                className="h-7 max-w-[110px] object-contain rounded"
              />
            )}
            <p className="font-display text-lg font-bold text-white">{brandName}</p>
          </div>
          <p className="mt-2.5 text-sm text-slate-400 leading-relaxed">
            {data.siteDescription}
          </p>
          {data.banglaNote && (
            <p className="mt-3 text-xs text-slate-400">{data.banglaNote}</p>
          )}
          {(fbUrl || waDigits || tgUrl) && (
            <div
              aria-label="Social media channels"
              className="mt-4 flex flex-wrap items-center gap-3 text-xs font-medium"
            >
              {fbUrl && (
                <a
                  href={fbUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white transition-colors"
                >
                  <Facebook className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                  <span>Facebook</span>
                </a>
              )}
              {waDigits && (
                <a
                  href={`https://wa.me/${waDigits}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  <span>WhatsApp</span>
                </a>
              )}
              {tgUrl && (
                <a
                  href={tgUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white transition-colors"
                >
                  <Send className="w-3.5 h-3.5 text-[var(--primary-accent-light)]" aria-hidden="true" />
                  <span>Telegram</span>
                </a>
              )}
            </div>
          )}
        </div>

        <div>
          <h3 className="text-sm font-semibold text-white">Popular Top-Ups</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {data.popularLinks
              .filter((link) => isSafeHttpOrRelativeUrl(link.target, true))
              .map((link) => (
                <li key={link.id}>{renderFooterLink(link)}</li>
              ))}
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-white">Support &amp; Account</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {data.supportLinks
              .filter((link) => isSafeHttpOrRelativeUrl(link.target, true))
              .map((link) => (
                <li key={link.id}>{renderFooterLink(link)}</li>
              ))}
            {helplineLine && (
              <li className="text-xs text-slate-400 pt-1">
                Helpline: {helplineLine}
              </li>
            )}
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-white">Useful Links</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {USEFUL_POLICY_LINKS.map((item) => (
              <li key={item.view}>
                <a
                  href={item.href}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(item.view);
                  }}
                  className="text-slate-400 hover:text-white transition-colors inline-block"
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="border-t border-[var(--footer-border)] pt-5 pb-24 sm:pb-10 px-4 text-center text-xs text-slate-400">
        {data.copyrightText}
      </div>
    </footer>
  );
}
