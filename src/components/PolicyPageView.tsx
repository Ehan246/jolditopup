import { ArrowLeft, FileText, Info, RotateCcw, ShieldCheck } from 'lucide-react';
import type { PolicyKey, PolicyPagesSettings } from '../types/store';
import {
  DEFAULT_POLICY_PAGES,
  POLICY_PAGE_META,
} from '../utils/adminLogic';

interface PolicyPageViewProps {
  policyKey: PolicyKey;
  policies?: PolicyPagesSettings;
  siteTitle?: string;
  onBackToHome: () => void;
  onNavigatePolicy: (policy: PolicyKey) => void;
}

const POLICY_ICONS: Record<PolicyKey, typeof FileText> = {
  terms: FileText,
  refund: RotateCcw,
  privacy: ShieldCheck,
  about: Info,
};

const POLICY_ORDER: PolicyKey[] = ['terms', 'refund', 'privacy', 'about'];

export function PolicyPageView({
  policyKey,
  policies,
  siteTitle,
  onBackToHome,
  onNavigatePolicy,
}: PolicyPageViewProps) {
  const meta = POLICY_PAGE_META[policyKey];
  const Icon = POLICY_ICONS[policyKey];
  const rawContent =
    policies?.[policyKey]?.trim() || DEFAULT_POLICY_PAGES[policyKey];
  const blocks = rawContent
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);

  const brandName =
    (siteTitle || '').split(/[—|–]/)[0]?.trim() || 'JoldiTopUp';

  return (
    <section
      aria-label={meta.title}
      className="max-w-4xl mx-auto py-2 sm:py-4 space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToHome}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--card-bg-dark)] hover:bg-slate-800 border border-[var(--card-border-dark)] text-slate-200 hover:text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-[var(--primary-accent-light)]" aria-hidden="true" />
          <span>Back to Home</span>
        </button>

        <nav
          aria-label="Policy pages"
          className="flex flex-wrap items-center gap-4 text-xs sm:text-sm"
        >
          {POLICY_ORDER.map((key) => {
            const item = POLICY_PAGE_META[key];
            const active = key === policyKey;
            return (
              <a
                key={key}
                href={item.path}
                aria-current={active ? 'page' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  if (!active) onNavigatePolicy(key);
                }}
                className={
                  active
                    ? 'font-semibold text-[var(--primary-accent-light)] border-b border-[var(--primary-border)] pb-0.5'
                    : 'text-slate-400 hover:text-white transition-colors pb-0.5'
                }
              >
                {item.title}
              </a>
            );
          })}
        </nav>
      </div>

      <article className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl overflow-hidden shadow-xl">
        <header className="px-6 py-7 sm:px-8 sm:py-8 border-b border-[var(--card-border-dark)]">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl bg-slate-800 border border-slate-700 text-[var(--primary-accent-light)] flex items-center justify-center shrink-0">
              <Icon className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--primary-accent-light)]">
                {brandName} · {meta.banglaTitle}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                {meta.title}
              </h1>
              <p className="text-sm text-slate-400 leading-relaxed max-w-2xl">
                {meta.subtitle}
              </p>
            </div>
          </div>
        </header>

        <div className="px-6 py-7 sm:px-8 sm:py-8 space-y-6">
          {blocks.map((block, idx) => {
            const lines = block
              .split('\n')
              .map((line) => line.trim())
              .filter(Boolean);
            const firstLine = lines[0] || '';
            const hasHeading =
              lines.length > 1 && /^\d+\.\s+/.test(firstLine);
            const bodyLines = hasHeading ? lines.slice(1) : lines;

            return (
              <div
                key={idx}
                className={
                  idx > 0 ? 'pt-5 border-t border-slate-800/80 space-y-2.5' : 'space-y-2.5'
                }
              >
                {hasHeading && (
                  <h2 className="font-display text-base sm:text-lg font-bold text-white">
                    {firstLine}
                  </h2>
                )}
                <div className="space-y-2 text-sm sm:text-[15px] text-slate-300 leading-relaxed">
                  {bodyLines.map((line, lineIdx) => {
                    const isBullet = line.startsWith('•') || line.startsWith('- ');
                    return (
                      <p
                        key={lineIdx}
                        className={isBullet ? 'pl-4 text-slate-300' : ''}
                      >
                        {line}
                      </p>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        <footer className="px-6 py-5 sm:px-8 border-t border-[var(--card-border-dark)] bg-slate-950/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-slate-400">
            Updated policies are managed by {brandName} administration.
          </p>
          <button
            type="button"
            onClick={onBackToHome}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer self-start sm:self-auto"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to Home</span>
          </button>
        </footer>
      </article>
    </section>
  );
}
