import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Bold,
  Check,
  Eye,
  FileText,
  Flame,
  Globe,
  Link2,
  List,
  ListOrdered,
  Loader2,
  Palette,
  RotateCcw,
  Save,
  Search,
  Share2,
  Sliders,
  Sparkles,
  Tag,
  Wallet,
  Wrench,
} from 'lucide-react';
import type {
  GameBadgeType,
  GameDescriptionSettings,
  GeneralSettings,
  GlassEffectSettings,
  GlassIntensity,
  MaintenanceSettings,
  PolicyKey,
  PolicyPagesSettings,
  SeoSettings,
  TopupProduct,
} from '../../types/store';
import {
  computeThemeColorScale,
  DEFAULT_GAME_DESCRIPTION,
  DEFAULT_GENERAL_SETTINGS,
  DEFAULT_GLASS_EFFECT,
  DEFAULT_MAINTENANCE_SETTINGS,
  DEFAULT_POLICY_PAGES,
  DEFAULT_SEO_META_DESCRIPTION,
  DEFAULT_SEO_META_TITLE,
  DEFAULT_THEME_COLOR,
  getGlassIntensitySpec,
  GLASS_INTENSITY_OPTIONS,
  normalizeGlassEffect,
  normalizeHexColor,
  POLICY_PAGE_META,
  THEME_COLOR_PRESETS,
  validateGameDescriptionInput,
  validateGeneralSettingsInput,
  validateMaintenanceSettingsInput,
  validatePoliciesInput,
  validateSeoSettingsInput,
  validateThemeColorInput,
} from '../../utils/adminLogic';
import { sanitizeRichHtml } from '../../utils/htmlSanitizer';

interface AdminGeneralSettingsSectionProps {
  general?: GeneralSettings;
  maintenance?: MaintenanceSettings;
  policies?: PolicyPagesSettings;
  gameDescription?: GameDescriptionSettings;
  themeColor?: string;
  glassEffect?: GlassEffectSettings;
  seoSettings?: SeoSettings;
  products: TopupProduct[];
  onSaveGeneral: (next: GeneralSettings) => Promise<void>;
  onSaveMaintenance?: (next: MaintenanceSettings) => Promise<void>;
  onSavePolicies?: (next: PolicyPagesSettings) => Promise<void>;
  onSaveGameDescription?: (next: GameDescriptionSettings) => Promise<void>;
  onSaveThemeColor?: (nextThemeColor: string) => Promise<void>;
  onSaveGlassEffect?: (nextGlassEffect: GlassEffectSettings) => Promise<void>;
  onSaveSeoSettings?: (nextSeo: SeoSettings) => Promise<void>;
  onNotifyToast?: (message: string) => void;
}

export function AdminGeneralSettingsSection({
  general,
  maintenance,
  policies,
  gameDescription,
  themeColor,
  glassEffect,
  seoSettings,
  products,
  onSaveGeneral,
  onSaveMaintenance,
  onSavePolicies,
  onSaveGameDescription,
  onSaveThemeColor,
  onSaveGlassEffect,
  onSaveSeoSettings,
  onNotifyToast,
}: AdminGeneralSettingsSectionProps) {
  const [form, setForm] = useState<GeneralSettings>(
    general ?? DEFAULT_GENERAL_SETTINGS
  );
  const [maintenanceForm, setMaintenanceForm] = useState<MaintenanceSettings>(
    maintenance ?? DEFAULT_MAINTENANCE_SETTINGS
  );
  const [savingMaintenance, setSavingMaintenance] = useState<boolean>(false);
  const [maintenanceSuccess, setMaintenanceSuccess] = useState<string | null>(
    null
  );
  const [maintenanceError, setMaintenanceError] = useState<string | null>(null);
  const [themeColorInput, setThemeColorInput] = useState<string>(() =>
    normalizeHexColor(themeColor, DEFAULT_THEME_COLOR)
  );
  const [savingThemeColor, setSavingThemeColor] = useState<boolean>(false);
  const [themeColorSuccess, setThemeColorSuccess] = useState<string | null>(
    null
  );
  const [themeColorError, setThemeColorError] = useState<string | null>(null);
  const [glassForm, setGlassForm] = useState<GlassEffectSettings>(() =>
    normalizeGlassEffect(glassEffect, DEFAULT_GLASS_EFFECT)
  );
  const [savingGlass, setSavingGlass] = useState<boolean>(false);
  const [glassSuccess, setGlassSuccess] = useState<string | null>(null);
  const [glassError, setGlassError] = useState<string | null>(null);
  const [seoForm, setSeoForm] = useState<SeoSettings>(() => ({
    metaTitle: seoSettings?.metaTitle ?? '',
    metaDescription: seoSettings?.metaDescription ?? '',
  }));
  const [savingSeo, setSavingSeo] = useState<boolean>(false);
  const [seoSuccess, setSeoSuccess] = useState<string | null>(null);
  const [seoError, setSeoError] = useState<string | null>(null);
  const [policiesForm, setPoliciesForm] = useState<PolicyPagesSettings>(() => ({
    terms: policies?.terms ?? DEFAULT_POLICY_PAGES.terms,
    refund: policies?.refund ?? DEFAULT_POLICY_PAGES.refund,
    privacy: policies?.privacy ?? DEFAULT_POLICY_PAGES.privacy,
    about: policies?.about ?? DEFAULT_POLICY_PAGES.about,
  }));
  const [savingPolicies, setSavingPolicies] = useState<boolean>(false);
  const [policiesSuccess, setPoliciesSuccess] = useState<string | null>(null);
  const [policiesError, setPoliciesError] = useState<string | null>(null);

  const [gameDescForm, setGameDescForm] = useState<GameDescriptionSettings>(() => ({
    warningNote:
      gameDescription?.warningNote ?? DEFAULT_GAME_DESCRIPTION.warningNote ?? '',
    content: gameDescription?.content ?? DEFAULT_GAME_DESCRIPTION.content,
  }));
  const [showGameDescPreview, setShowGameDescPreview] = useState<boolean>(false);
  const [savingGameDesc, setSavingGameDesc] = useState<boolean>(false);
  const [gameDescSuccess, setGameDescSuccess] = useState<string | null>(null);
  const [gameDescError, setGameDescError] = useState<string | null>(null);
  const gameDescTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const [badgeSearch, setBadgeSearch] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (maintenance) {
      setMaintenanceForm(maintenance);
    }
  }, [maintenance]);

  useEffect(() => {
    if (themeColor) {
      setThemeColorInput(normalizeHexColor(themeColor, DEFAULT_THEME_COLOR));
    }
  }, [themeColor]);

  useEffect(() => {
    if (glassEffect) {
      setGlassForm(normalizeGlassEffect(glassEffect, DEFAULT_GLASS_EFFECT));
    }
  }, [glassEffect]);

  useEffect(() => {
    if (seoSettings) {
      setSeoForm({
        metaTitle: seoSettings.metaTitle ?? '',
        metaDescription: seoSettings.metaDescription ?? '',
      });
    }
  }, [seoSettings?.metaTitle, seoSettings?.metaDescription]);

  useEffect(() => {
    if (policies) {
      setPoliciesForm({
        terms: policies.terms,
        refund: policies.refund,
        privacy: policies.privacy,
        about: policies.about,
      });
    }
  }, [policies?.terms, policies?.refund, policies?.privacy, policies?.about]);

  useEffect(() => {
    if (gameDescription) {
      setGameDescForm({
        warningNote: gameDescription.warningNote ?? '',
        content: gameDescription.content,
      });
    }
  }, [gameDescription?.content, gameDescription?.warningNote]);

  useEffect(() => {
    if (general) {
      setForm(general);
    }
  }, [general]);

  const filteredGames = useMemo(() => {
    const q = badgeSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.categoryLabel.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q)
    );
  }, [products, badgeSearch]);

  const setBadgeForGame = (productId: string, badge: GameBadgeType) => {
    setForm((prev) => ({
      ...prev,
      gameBadges: {
        ...prev.gameBadges,
        [productId]: badge,
      },
    }));
  };

  const handleResetDefaults = () => {
    setForm(DEFAULT_GENERAL_SETTINGS);
    setSuccessMsg(null);
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMsg(null);
    setErrorMsg(null);

    const normalized: GeneralSettings = {
      ...form,
      minOrderAmountBdt: Number(form.minOrderAmountBdt) || 1,
      minWalletDepositBdt: Number(form.minWalletDepositBdt) || 10,
    };

    const check = validateGeneralSettingsInput(normalized);
    if (!check.valid) {
      setErrorMsg(check.error ?? 'Check General Settings inputs.');
      return;
    }

    setSaving(true);
    try {
      await onSaveGeneral(normalized);
      const msg =
        'General & Micro settings saved to Realtime Database (settings/general).';
      setSuccessMsg(msg);
      onNotifyToast?.('General & Micro settings saved.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to save general settings.'
      );
    } finally {
      setSaving(false);
    }
  };

  const activeBadgeCount = useMemo(
    () =>
      Object.values(form.gameBadges ?? {}).filter(
        (val) => val === 'hot' || val === 'new'
      ).length,
    [form.gameBadges]
  );

  const handleSaveMaintenanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveMaintenance) return;
    setMaintenanceSuccess(null);
    setMaintenanceError(null);

    const payload: MaintenanceSettings = {
      enabled: Boolean(maintenanceForm.enabled),
      message: maintenanceForm.message.trim(),
      estimatedReturn: (maintenanceForm.estimatedReturn || '').trim(),
    };

    const check = validateMaintenanceSettingsInput(payload);
    if (!check.valid) {
      setMaintenanceError(
        check.error ?? 'Please review the Maintenance Mode fields.'
      );
      return;
    }

    setSavingMaintenance(true);
    try {
      await onSaveMaintenance(payload);
      const statusText = payload.enabled
        ? 'Maintenance Mode is now ON across the storefront.'
        : 'Maintenance Mode saved (currently OFF).';
      setMaintenanceSuccess(statusText);
      onNotifyToast?.(
        payload.enabled
          ? 'Maintenance Mode turned ON.'
          : 'Maintenance settings saved.'
      );
    } catch (err) {
      setMaintenanceError(
        err instanceof Error
          ? err.message
          : 'Unable to save Maintenance Mode settings.'
      );
    } finally {
      setSavingMaintenance(false);
    }
  };

  const handleSavePoliciesSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSavePolicies) return;
    setPoliciesSuccess(null);
    setPoliciesError(null);

    const payload: PolicyPagesSettings = {
      terms: policiesForm.terms.trim(),
      refund: policiesForm.refund.trim(),
      privacy: policiesForm.privacy.trim(),
      about: policiesForm.about.trim(),
    };

    const check = validatePoliciesInput(payload);
    if (!check.valid) {
      setPoliciesError(check.error ?? 'Please fill in all policy fields.');
      return;
    }

    setSavingPolicies(true);
    try {
      await onSavePolicies(payload);
      const msg = 'Policies & About content saved to Realtime Database (settings/policies).';
      setPoliciesSuccess(msg);
      onNotifyToast?.('Policies & About content saved.');
    } catch (err) {
      setPoliciesError(
        err instanceof Error ? err.message : 'Unable to save Policies & About content.'
      );
    } finally {
      setSavingPolicies(false);
    }
  };

  const applyGameDescFormatting = (
    kind: 'bold' | 'link' | 'ul' | 'ol' | 'br'
  ) => {
    const el = gameDescTextareaRef.current;
    const current = gameDescForm.content;
    const start = el ? el.selectionStart : current.length;
    const end = el ? el.selectionEnd : current.length;
    const selected = current.slice(start, end);

    let insertion = '';
    if (kind === 'bold') {
      insertion = `<b>${selected || 'গুরুত্বপূর্ণ তথ্য'}</b>`;
    } else if (kind === 'link') {
      insertion = `<a href="https://">${selected || 'Support Link'}</a>`;
    } else if (kind === 'ul') {
      insertion = `\n<ul>\n<li>${selected || 'নিয়ম ১'}</li>\n<li>নিয়ম ২</li>\n</ul>\n`;
    } else if (kind === 'ol') {
      insertion = `\n<ol>\n<li>${selected || 'ধাপ ১'}</li>\n<li>ধাপ ২</li>\n</ol>\n`;
    } else {
      insertion = '<br />\n';
    }

    const updated =
      current.slice(0, start) + insertion + current.slice(end);
    setGameDescForm((prev) => ({ ...prev, content: updated }));
    if (el) {
      window.setTimeout(() => {
        el.focus();
      }, 0);
    }
  };

  const handleSaveGameDescriptionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveGameDescription) return;
    setGameDescSuccess(null);
    setGameDescError(null);

    const payload: GameDescriptionSettings = {
      warningNote: (gameDescForm.warningNote ?? '').trim(),
      content: gameDescForm.content.trim(),
    };

    const check = validateGameDescriptionInput(payload);
    if (!check.valid) {
      setGameDescError(
        check.error ?? 'Please enter valid Game Description content.'
      );
      return;
    }

    setSavingGameDesc(true);
    try {
      await onSaveGameDescription(payload);
      const msg =
        'Global Game Description saved to Realtime Database (settings/gameDescription).';
      setGameDescSuccess(msg);
      onNotifyToast?.('Global Game Description saved.');
    } catch (err) {
      setGameDescError(
        err instanceof Error
          ? err.message
          : 'Unable to save Global Game Description.'
      );
    } finally {
      setSavingGameDesc(false);
    }
  };

  const resolvedPreviewHex = normalizeHexColor(
    themeColorInput,
    normalizeHexColor(themeColor, DEFAULT_THEME_COLOR)
  );
  const previewPalette = useMemo(
    () => computeThemeColorScale(resolvedPreviewHex),
    [resolvedPreviewHex]
  );

  const handleSaveThemeColorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveThemeColor) return;
    setThemeColorSuccess(null);
    setThemeColorError(null);

    const check = validateThemeColorInput(themeColorInput);
    if (!check.valid) {
      setThemeColorError(
        check.error ?? 'Enter a valid 6-digit hex colour code.'
      );
      return;
    }

    const cleanHex = normalizeHexColor(themeColorInput, DEFAULT_THEME_COLOR);
    setThemeColorInput(cleanHex);
    setSavingThemeColor(true);
    try {
      await onSaveThemeColor(cleanHex);
      const msg = `Theme colour ${cleanHex} saved to Realtime Database (settings/themeColor).`;
      setThemeColorSuccess(msg);
      onNotifyToast?.('Theme colour updated across storefront.');
    } catch (err) {
      setThemeColorError(
        err instanceof Error ? err.message : 'Unable to save theme colour.'
      );
    } finally {
      setSavingThemeColor(false);
    }
  };

  const handleSaveGlassSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveGlassEffect) return;
    setGlassSuccess(null);
    setGlassError(null);
    const clean = normalizeGlassEffect(glassForm, DEFAULT_GLASS_EFFECT);
    setSavingGlass(true);
    try {
      await onSaveGlassEffect(clean);
      const label = clean.enabled
        ? `enabled (${clean.intensity})`
        : 'disabled (solid theme)';
      setGlassSuccess(
        `Glass effect ${label} saved to Realtime Database (settings/glassEffect).`
      );
      onNotifyToast?.(
        clean.enabled
          ? `Glassmorphism enabled (${clean.intensity}).`
          : 'Glassmorphism turned off — using solid theme.'
      );
    } catch (err) {
      setGlassError(
        err instanceof Error ? err.message : 'Unable to save glass effect settings.'
      );
    } finally {
      setSavingGlass(false);
    }
  };

  const handleSaveSeoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveSeoSettings) return;
    setSeoSuccess(null);
    setSeoError(null);

    const payload: SeoSettings = {
      metaTitle: (seoForm.metaTitle || '').trim(),
      metaDescription: (seoForm.metaDescription || '').trim(),
    };

    const check = validateSeoSettingsInput(payload);
    if (!check.valid) {
      setSeoError(check.error ?? 'Please review the SEO Settings fields.');
      return;
    }

    setSavingSeo(true);
    try {
      await onSaveSeoSettings(payload);
      const msg =
        'SEO Settings saved to Realtime Database (settings/seo).';
      setSeoSuccess(msg);
      onNotifyToast?.('SEO Settings saved.');
    } catch (err) {
      setSeoError(
        err instanceof Error ? err.message : 'Unable to save SEO Settings.'
      );
    } finally {
      setSavingSeo(false);
    }
  };

  return (
    <section aria-label="General and Micro Settings" className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Site &amp; General Settings
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Control Maintenance Mode, homepage hero labels, manual checkout instructions, toast messages, footer social links, minimum limits, and Hot/New game badges.
          </p>
        </div>

        <button
          type="button"
          onClick={handleResetDefaults}
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-3 py-2 bg-[var(--card-bg)] border border-slate-300 hover:bg-[var(--surface-subtle)] text-slate-700 text-xs font-semibold rounded-lg cursor-pointer self-start sm:self-auto"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Reset Defaults</span>
        </button>
      </div>

      {/* Maintenance Mode Settings Card */}
      {onSaveMaintenance && (
        <form
          onSubmit={handleSaveMaintenanceSubmit}
          aria-label="Maintenance Mode settings"
          className="bg-slate-900 border border-slate-800 text-slate-100 rounded-xl p-5 sm:p-6 space-y-5 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
            <div className="flex items-start gap-3">
              <span
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                  maintenanceForm.enabled
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : 'bg-[var(--primary-color)]/20 text-[var(--primary-accent-light)] border border-[var(--primary-border)]/40'
                }`}
              >
                <Wrench className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-display text-base font-bold text-white">
                  Maintenance Mode
                </h2>
                <p className="text-xs text-slate-400">
                  When turned ON and saved, non-admin visitors see a full-screen maintenance notice instead of the storefront (saved to{' '}
                  <code className="font-mono-tabular text-[var(--primary-accent-light)]">
                    settings/maintenance
                  </code>
                  ).
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={maintenanceForm.enabled}
              aria-label="Toggle Maintenance Mode"
              onClick={() =>
                setMaintenanceForm((prev) => ({
                  ...prev,
                  enabled: !prev.enabled,
                }))
              }
              className="inline-flex items-center gap-2.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-accent-light)] rounded-lg p-1"
            >
              <span
                className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors ${
                  maintenanceForm.enabled ? 'bg-amber-500' : 'bg-slate-700'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-[var(--card-bg)] shadow-sm transform transition-transform ${
                    maintenanceForm.enabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </span>
              <span
                className={`text-xs font-bold ${
                  maintenanceForm.enabled ? 'text-amber-300' : 'text-slate-300'
                }`}
              >
                {maintenanceForm.enabled ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>

          {maintenanceError && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-rose-950/70 border border-rose-500/40 text-xs font-medium text-rose-200"
            >
              {maintenanceError}
            </div>
          )}

          {maintenanceSuccess && (
            <div
              role="status"
              className="p-3 rounded-lg bg-emerald-950/70 border border-emerald-500/40 text-xs font-medium text-emerald-200 flex items-center gap-2"
            >
              <Check className="w-4 h-4 shrink-0 text-emerald-400" aria-hidden="true" />
              <span>{maintenanceSuccess}</span>
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label
                htmlFor="maintenance-custom-message"
                className="block text-xs font-semibold text-slate-200 mb-1.5"
              >
                Custom Maintenance Message (English or Bengali)
              </label>
              <textarea
                id="maintenance-custom-message"
                rows={3}
                value={maintenanceForm.message}
                onChange={(e) =>
                  setMaintenanceForm((prev) => ({
                    ...prev,
                    message: e.target.value,
                  }))
                }
                maxLength={500}
                placeholder="We are upgrading the server. Back soon! / সার্ভার আপগ্রেডের কাজ চলছে, কিছুক্ষণের মধ্যেই ফিরে আসছি!"
                className="w-full px-3.5 py-2.5 text-sm bg-slate-950 border border-slate-700 text-white placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="flex-1">
                <label
                  htmlFor="maintenance-estimated-return"
                  className="block text-xs font-semibold text-slate-200 mb-1.5"
                >
                  Estimated Return Time (Optional)
                </label>
                <input
                  id="maintenance-estimated-return"
                  type="text"
                  value={maintenanceForm.estimatedReturn ?? ''}
                  onChange={(e) =>
                    setMaintenanceForm((prev) => ({
                      ...prev,
                      estimatedReturn: e.target.value,
                    }))
                  }
                  maxLength={120}
                  placeholder="e.g. Today at 11:30 PM BST or ৩০ মিনিট পর"
                  className="w-full px-3.5 py-2 text-sm bg-slate-950 border border-slate-700 text-white placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                />
              </div>

              <button
                type="submit"
                disabled={savingMaintenance}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] disabled:opacity-60 text-white text-xs font-semibold rounded-lg cursor-pointer shrink-0 shadow-xs"
              >
                {savingMaintenance ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>
                  {savingMaintenance
                    ? 'Saving Maintenance...'
                    : 'Save Maintenance Settings'}
                </span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Theme Colour Card */}
      <form
        onSubmit={handleSaveThemeColorSubmit}
        aria-label="Theme Colour settings"
        className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl p-5 sm:p-6 space-y-5 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--card-border)]">
          <div className="flex items-center gap-2.5">
            <span
              className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
              style={{
                backgroundColor: previewPalette.scale[50],
                color: previewPalette.scale[700],
              }}
            >
              <Palette className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
                Theme Colour
              </h2>
              <p className="text-xs text-slate-500">
                Choose the primary brand colour applied across the site background, buttons, active tabs, and highlights. Saved at{' '}
                <code className="font-mono-tabular">settings/themeColor</code>.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setThemeColorInput(DEFAULT_THEME_COLOR);
                setThemeColorSuccess(null);
                setThemeColorError(null);
              }}
              className="inline-flex items-center gap-1 px-3 py-2 bg-[var(--card-bg)] border border-slate-300 hover:bg-[var(--surface-subtle)] text-slate-700 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset Default</span>
            </button>

            <button
              type="submit"
              disabled={savingThemeColor || !onSaveThemeColor}
              style={{
                backgroundColor: previewPalette.scale[700],
                color: '#ffffff',
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 disabled:opacity-60 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer shadow-xs transition-opacity hover:opacity-95"
            >
              {savingThemeColor ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>
                {savingThemeColor ? 'Saving Colour...' : 'Save Theme Colour'}
              </span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Controls: Color Picker, Hex Input & Swatches */}
          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div>
                <label
                  htmlFor="site-settings-theme-color-picker"
                  className="block text-xs font-bold text-slate-800 mb-1.5"
                >
                  Colour Picker
                </label>
                <div className="flex items-center gap-2.5 px-3 py-2 bg-[var(--surface-subtle)] border border-slate-300 rounded-lg">
                  <input
                    id="site-settings-theme-color-picker"
                    name="theme-color-picker"
                    type="color"
                    aria-label="Theme colour picker"
                    value={resolvedPreviewHex}
                    onChange={(e) => {
                      setThemeColorInput(e.target.value.toLowerCase());
                      setThemeColorError(null);
                      setThemeColorSuccess(null);
                    }}
                    className="w-9 h-7 rounded border border-slate-300 bg-transparent cursor-pointer shrink-0 p-0"
                  />
                  <span className="text-xs font-medium text-slate-600 truncate">
                    Pick any custom shade
                  </span>
                </div>
              </div>

              <div>
                <label
                  htmlFor="site-settings-theme-color-hex"
                  className="block text-xs font-bold text-slate-800 mb-1.5"
                >
                  Hex Code
                </label>
                <input
                  id="site-settings-theme-color-hex"
                  name="theme-color-hex"
                  type="text"
                  value={themeColorInput}
                  onChange={(e) => {
                    setThemeColorInput(e.target.value);
                    setThemeColorError(null);
                    setThemeColorSuccess(null);
                  }}
                  maxLength={7}
                  placeholder="#6d28d9"
                  className="w-full px-3.5 py-2 text-sm font-mono-tabular bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold text-slate-800">
                Preset Swatches
              </p>
              <div
                role="group"
                aria-label="Preset theme colour swatches"
                className="grid grid-cols-2 sm:grid-cols-4 gap-2"
              >
                {THEME_COLOR_PRESETS.map((preset) => {
                  const active =
                    resolvedPreviewHex.toLowerCase() === preset.hex.toLowerCase();
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-label={`Select ${preset.label} (${preset.hex})`}
                      aria-pressed={active}
                      onClick={() => {
                        setThemeColorInput(preset.hex);
                        setThemeColorError(null);
                        setThemeColorSuccess(null);
                      }}
                      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-slate-900 border-slate-900 text-white shadow-xs'
                          : 'bg-[var(--card-bg)] border-slate-300 text-slate-800 hover:bg-[var(--surface-subtle)]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          aria-hidden="true"
                          className="w-4 h-4 rounded-md border border-black/15 shrink-0"
                          style={{ backgroundColor: preset.hex }}
                        />
                        <span className="truncate">{preset.label}</span>
                      </span>
                      {active && (
                        <Check className="w-3.5 h-3.5 shrink-0 text-white" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Live Storefront Preview */}
          <div
            aria-label="Theme colour live preview"
            data-testid="theme-color-live-preview"
            className="lg:col-span-5 rounded-xl bg-slate-950 border border-slate-800 overflow-hidden text-slate-100"
          >
            <div
              className="px-3.5 py-2 text-[11px] font-medium flex items-center justify-between gap-2"
              style={{
                backgroundColor: previewPalette.scale[900],
                color: '#ffffff',
              }}
            >
              <span className="truncate">Live Notice Bar Preview</span>
              <span className="font-mono-tabular text-[10px] uppercase opacity-90 shrink-0">
                {resolvedPreviewHex}
              </span>
            </div>

            <div
              className="p-4 space-y-3"
              style={{
                backgroundColor: previewPalette.pageBgDark,
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="font-display text-sm font-extrabold tracking-tight"
                  style={{ color: previewPalette.scale[300] }}
                >
                  JoldiTopUp
                </span>
                <span
                  className="px-2.5 py-1 rounded-full text-[11px] font-semibold"
                  style={{
                    backgroundColor: previewPalette.hex,
                    color: previewPalette.onPrimary,
                  }}
                >
                  All Games
                </span>
              </div>

              <div
                className="rounded-lg border p-3 space-y-2.5 shadow-md"
                style={{
                  backgroundColor: previewPalette.cardBgDark,
                  borderColor: previewPalette.scale[500],
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white truncate">
                    Free Fire Diamond (BD)
                  </span>
                  <span
                    className="font-mono-tabular text-xs font-bold shrink-0 px-2 py-0.5 rounded"
                    style={{
                      backgroundColor: previewPalette.scale[900],
                      color: previewPalette.scale[300],
                    }}
                  >
                    ৳115
                  </span>
                </div>

                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    tabIndex={-1}
                    style={{
                      backgroundColor: previewPalette.hex,
                      color: previewPalette.onPrimary,
                    }}
                    className="flex-1 py-1.5 px-3 rounded-lg text-xs font-bold text-center"
                  >
                    Order Top-Up
                  </button>
                  <span
                    className="py-1.5 px-2.5 rounded-lg text-[11px] font-semibold border font-mono-tabular"
                    style={{
                      borderColor: previewPalette.cardBorderDark,
                      color: previewPalette.scale[300],
                    }}
                  >
                    {previewPalette.pageBgDark}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {themeColorError && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700"
          >
            {themeColorError}
          </div>
        )}

        {themeColorSuccess && (
          <div
            role="status"
            className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-center gap-2"
          >
            <Check className="w-4 h-4 shrink-0 text-emerald-600" aria-hidden="true" />
            <span>{themeColorSuccess}</span>
          </div>
        )}
      </form>

      {/* Glass Effect (Glassmorphism) Card */}
      <form
        onSubmit={handleSaveGlassSubmit}
        aria-label="Glass Effect"
        className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl p-5 sm:p-6 space-y-5 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--card-border)]">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-lg bg-[var(--primary-light)] text-[var(--primary-text)] flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Glass Effect
              </h2>
              <p className="text-xs text-slate-500">
                Toggle Apple-style frosted glass surfaces across cards, navbar, modals, and footer. Saved to{' '}
                <code className="font-mono-tabular">settings/glassEffect</code>.
              </p>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingGlass || !onSaveGlassEffect}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] disabled:opacity-60 text-[var(--primary-on)] text-xs font-semibold rounded-lg cursor-pointer shadow-xs"
          >
            {savingGlass ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{savingGlass ? 'Saving...' : 'Save Glass Effect'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 space-y-5">
            <div className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--card-border)]">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Enable Frosted Glass Theme
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  When OFF, the site uses the clean solid theme with zero blur overhead.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={glassForm.enabled}
                aria-label="Toggle Glass Effect"
                onClick={() =>
                  setGlassForm((prev) => ({ ...prev, enabled: !prev.enabled }))
                }
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-color)] ${
                  glassForm.enabled ? 'bg-[var(--primary-color)]' : 'bg-slate-300'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                    glassForm.enabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="glass-intensity-slider"
                  className="text-xs font-semibold text-slate-700"
                >
                  Glass Intensity
                </label>
                <span className="text-xs font-semibold text-[var(--primary-text)] capitalize">
                  {glassForm.intensity}
                </span>
              </div>

              <input
                id="glass-intensity-slider"
                name="glass-intensity"
                type="range"
                min={0}
                max={2}
                step={1}
                disabled={!glassForm.enabled}
                value={
                  glassForm.intensity === 'light'
                    ? 0
                    : glassForm.intensity === 'strong'
                      ? 2
                      : 1
                }
                onChange={(e) => {
                  const idx = Number(e.target.value);
                  const nextIntensity: GlassIntensity =
                    idx === 0 ? 'light' : idx === 2 ? 'strong' : 'medium';
                  setGlassForm((prev) => ({ ...prev, intensity: nextIntensity }));
                }}
                className="w-full accent-[var(--primary-color)] disabled:opacity-40 cursor-pointer"
              />

              <div className="grid grid-cols-3 gap-2">
                {GLASS_INTENSITY_OPTIONS.map((opt) => {
                  const active = glassForm.intensity === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={!glassForm.enabled}
                      onClick={() =>
                        setGlassForm((prev) => ({ ...prev, intensity: opt.id }))
                      }
                      className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer disabled:opacity-40 ${
                        active
                          ? 'bg-[var(--primary-light)] border-[var(--primary-color)] text-[var(--primary-text)]'
                          : 'bg-[var(--card-bg)] border-[var(--card-border)] text-slate-700 hover:bg-[var(--surface-subtle)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <p className="text-[11px] text-slate-500">
                {getGlassIntensitySpec(glassForm.intensity).description}
              </p>
            </div>
          </div>

          <div className="lg:col-span-5">
            {(() => {
              const spec = getGlassIntensitySpec(glassForm.intensity);
              return (
                <div
                  data-testid="glass-effect-live-preview"
                  className="glass-preview-backdrop rounded-xl p-4 border border-[var(--card-border)]"
                >
                  <div
                    className={`rounded-xl p-4 border transition-all ${
                      glassForm.enabled
                        ? 'glass-preview-surface'
                        : 'bg-[var(--card-bg)] border-[var(--card-border)] shadow-sm'
                    }`}
                    style={
                      glassForm.enabled
                        ? ({
                            '--preview-glass-blur': `${spec.blurPx}px`,
                            '--preview-glass-sat': `${spec.saturatePct}%`,
                            '--preview-glass-bg': spec.bgLight,
                            '--preview-glass-border': spec.borderLight,
                          } as React.CSSProperties)
                        : undefined
                    }
                  >
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--primary-text)]">
                      {glassForm.enabled
                        ? `Glass ON · ${spec.label} (${spec.blurPx}px blur)`
                        : 'Glass OFF · Solid Theme'}
                    </p>
                    <p className="mt-1 font-display text-sm font-bold text-slate-900">
                      Free Fire Diamond Top-Up
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Live preview of frosted surfaces over the tinted backdrop.
                    </p>
                    <div className="mt-3 flex items-center gap-2">
                      <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-[var(--primary-color)] text-[var(--primary-on)] text-[11px] font-semibold">
                        Order Now
                      </span>
                      <span className="inline-flex items-center px-2 py-1 rounded-lg bg-[var(--primary-light)] border border-[var(--primary-border-soft)] text-[var(--primary-text)] text-[11px] font-semibold">
                        ৳120.00
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>

        {glassError && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700"
          >
            {glassError}
          </div>
        )}

        {glassSuccess && (
          <div
            role="status"
            className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-center gap-2"
          >
            <Check className="w-4 h-4 shrink-0 text-emerald-600" aria-hidden="true" />
            <span>{glassSuccess}</span>
          </div>
        )}
      </form>

      {/* SEO Settings Card */}
      <form
        onSubmit={handleSaveSeoSubmit}
        aria-label="SEO Settings"
        className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl p-5 sm:p-6 space-y-5 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--card-border)]">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-lg bg-[var(--primary-light)] text-[var(--primary-text)] flex items-center justify-center shrink-0">
              <Globe className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
                SEO Settings
              </h2>
              <p className="text-xs text-slate-500">
                Edit Meta Title &amp; Meta Description dynamically (updates <code className="font-mono-tabular">og:*</code> &amp; <code className="font-mono-tabular">twitter:*</code> tags live). Saved at{' '}
                <code className="font-mono-tabular">settings/seo</code>.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSeoForm({ metaTitle: '', metaDescription: '' });
                setSeoError(null);
                setSeoSuccess(null);
              }}
              className="inline-flex items-center gap-1 px-3 py-2 bg-[var(--card-bg)] border border-slate-300 hover:bg-[var(--surface-subtle)] text-slate-700 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Use Fallback Defaults</span>
            </button>

            <button
              type="submit"
              disabled={savingSeo || !onSaveSeoSettings}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] disabled:opacity-60 text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
            >
              {savingSeo ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{savingSeo ? 'Saving SEO...' : 'Save SEO Settings'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 space-y-4">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="site-settings-seo-meta-title"
                  className="block text-xs font-bold text-slate-800"
                >
                  Meta Title
                </label>
                <span className="font-mono-tabular text-[11px] text-slate-500">
                  {seoForm.metaTitle.length}/160
                </span>
              </div>
              <input
                id="site-settings-seo-meta-title"
                name="seo-meta-title"
                type="text"
                value={seoForm.metaTitle}
                onChange={(e) => {
                  setSeoForm((prev) => ({ ...prev, metaTitle: e.target.value }));
                  setSeoError(null);
                  setSeoSuccess(null);
                }}
                maxLength={160}
                placeholder={DEFAULT_SEO_META_TITLE}
                className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Recommended 30–60 chars. Leave blank to keep default from index.html.
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="site-settings-seo-meta-description"
                  className="block text-xs font-bold text-slate-800"
                >
                  Meta Description
                </label>
                <span className="font-mono-tabular text-[11px] text-slate-500">
                  {seoForm.metaDescription.length}/500
                </span>
              </div>
              <textarea
                id="site-settings-seo-meta-description"
                name="seo-meta-description"
                rows={3}
                value={seoForm.metaDescription}
                onChange={(e) => {
                  setSeoForm((prev) => ({
                    ...prev,
                    metaDescription: e.target.value,
                  }));
                  setSeoError(null);
                  setSeoSuccess(null);
                }}
                maxLength={500}
                placeholder={DEFAULT_SEO_META_DESCRIPTION}
                className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] leading-relaxed"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Recommended 120–160 chars. Syncs automatically with og:description.
              </p>
            </div>
          </div>

          {/* Search Engine Snippet Preview */}
          <div
            aria-label="SEO snippet preview"
            data-testid="seo-snippet-preview"
            className="lg:col-span-5 rounded-xl bg-slate-950 border border-slate-800 p-4 space-y-2 text-slate-200"
          >
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Search &amp; Social Share Preview
            </p>
            <p className="text-xs text-emerald-400 truncate">
              https://jolditopup.com
            </p>
            <h3 className="text-sm font-semibold text-[var(--primary-accent-light)] leading-snug line-clamp-2">
              {seoForm.metaTitle.trim() || DEFAULT_SEO_META_TITLE}
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed line-clamp-3">
              {seoForm.metaDescription.trim() || DEFAULT_SEO_META_DESCRIPTION}
            </p>
          </div>
        </div>

        {seoError && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700"
          >
            {seoError}
          </div>
        )}

        {seoSuccess && (
          <div
            role="status"
            className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-center gap-2"
          >
            <Check className="w-4 h-4 shrink-0 text-emerald-600" aria-hidden="true" />
            <span>{seoSuccess}</span>
          </div>
        )}
      </form>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Top Action Bar */}
        <div className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-lg bg-[var(--primary-light)] text-[var(--primary-text)] flex items-center justify-center">
              <Sliders className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <p className="font-display text-sm sm:text-base font-bold text-slate-900">
                Storefront Micro Controls
              </p>
              <p className="text-xs text-slate-500">
                Changes sync live across the homepage, checkout, wallet, and footer.
              </p>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] disabled:opacity-60 text-white text-xs font-semibold rounded-lg cursor-pointer shadow-xs"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{saving ? 'Saving Settings...' : 'Save General Settings'}</span>
          </button>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700"
          >
            {errorMsg}
          </div>
        )}

        {successMsg && (
          <div
            role="status"
            className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-center gap-2"
          >
            <Check className="w-4 h-4 shrink-0 text-emerald-600" aria-hidden="true" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* 1. Editable Homepage Hero Labels */}
        <div className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl p-5 sm:p-6 space-y-4 shadow-xs">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <Sparkles className="w-4 h-4 text-[var(--primary-text)]" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-slate-900">
              Homepage Hero Labels
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="gen-hero-title"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Hero Headline Title
              </label>
              <input
                id="gen-hero-title"
                type="text"
                value={form.heroTitle}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, heroTitle: e.target.value }))
                }
                maxLength={120}
                placeholder="e.g. Instant Free Fire Diamond Top-Up"
                className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
            </div>

            <div>
              <label
                htmlFor="gen-hero-cta"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Main CTA Button Text
              </label>
              <input
                id="gen-hero-cta"
                type="text"
                value={form.heroCtaLabel}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, heroCtaLabel: e.target.value }))
                }
                maxLength={60}
                placeholder="e.g. Top Up Diamonds"
                className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="gen-hero-subtitle"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Hero Subtitle
              </label>
              <textarea
                id="gen-hero-subtitle"
                rows={2}
                value={form.heroSubtitle}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, heroSubtitle: e.target.value }))
                }
                maxLength={300}
                placeholder="24/7 automated delivery in under 10 seconds..."
                className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
            </div>
          </div>
        </div>

        {/* 2. Checkout Instructions & Toast Messages */}
        <div className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl p-5 sm:p-6 space-y-4 shadow-xs">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <Bell className="w-4 h-4 text-[var(--primary-text)]" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-slate-900">
              Checkout Instructions &amp; Order Toast Messages
            </h2>
          </div>

          <div>
            <label
              htmlFor="gen-checkout-instructions"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Manual Payment Instructions
            </label>
            <textarea
              id="gen-checkout-instructions"
              rows={2}
              value={form.checkoutInstructions}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  checkoutInstructions: e.target.value,
                }))
              }
              maxLength={500}
              placeholder="Send money to the {method} number below..."
              className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Optional placeholders: <code className="font-mono-tabular">{'{method}'}</code>,{' '}
              <code className="font-mono-tabular">{'{amount}'}</code>,{' '}
              <code className="font-mono-tabular">{'{number}'}</code>. Shown in Checkout &amp; Wallet Deposit forms.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="gen-order-success-msg"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Order Success Toast Message
              </label>
              <input
                id="gen-order-success-msg"
                type="text"
                value={form.orderSuccessMessage}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    orderSuccessMessage: e.target.value,
                  }))
                }
                maxLength={240}
                placeholder="Order confirmed! Your recharge is queued..."
                className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
            </div>

            <div>
              <label
                htmlFor="gen-order-error-msg"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Order Error Toast Message
              </label>
              <input
                id="gen-order-error-msg"
                type="text"
                value={form.orderErrorMessage}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    orderErrorMessage: e.target.value,
                  }))
                }
                maxLength={240}
                placeholder="Unable to place order right now..."
                className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
            </div>
          </div>
        </div>

        {/* 3. Minimum Amounts & Footer Social Links */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl p-5 sm:p-6 space-y-4 shadow-xs">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <Wallet className="w-4 h-4 text-[var(--primary-text)]" aria-hidden="true" />
              <h2 className="font-display text-base font-bold text-slate-900">
                Minimum Order &amp; Wallet Amounts
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="gen-min-order"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Minimum Top-Up Order (BDT)
                </label>
                <input
                  id="gen-min-order"
                  type="number"
                  min={1}
                  max={50000}
                  value={form.minOrderAmountBdt}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      minOrderAmountBdt: Math.max(
                        1,
                        Number(e.target.value) || 1
                      ),
                    }))
                  }
                  className="w-full px-3.5 py-2 text-sm font-mono-tabular bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Blocks orders below this total (৳).
                </p>
              </div>

              <div>
                <label
                  htmlFor="gen-min-wallet"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Minimum Wallet Add Money (BDT)
                </label>
                <input
                  id="gen-min-wallet"
                  type="number"
                  min={1}
                  max={50000}
                  value={form.minWalletDepositBdt}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      minWalletDepositBdt: Math.max(
                        1,
                        Number(e.target.value) || 1
                      ),
                    }))
                  }
                  className="w-full px-3.5 py-2 text-sm font-mono-tabular bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Minimum deposit accepted in Wallet.
                </p>
              </div>
            </div>
          </div>

          <div className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl p-5 sm:p-6 space-y-4 shadow-xs">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <Share2 className="w-4 h-4 text-[var(--primary-text)]" aria-hidden="true" />
              <h2 className="font-display text-base font-bold text-slate-900">
                Footer Social Links
              </h2>
            </div>

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="gen-social-fb"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Facebook Page URL
                </label>
                <input
                  id="gen-social-fb"
                  type="url"
                  value={form.facebookUrl}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, facebookUrl: e.target.value }))
                  }
                  placeholder="https://facebook.com/yourpage"
                  className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="gen-social-wa"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    WhatsApp Number
                  </label>
                  <input
                    id="gen-social-wa"
                    type="text"
                    value={form.whatsappNumber}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        whatsappNumber: e.target.value,
                      }))
                    }
                    placeholder="8801700000000"
                    className="w-full px-3.5 py-2 text-sm font-mono-tabular bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="gen-social-tg"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Telegram Link
                  </label>
                  <input
                    id="gen-social-tg"
                    type="url"
                    value={form.telegramUrl}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        telegramUrl: e.target.value,
                      }))
                    }
                    placeholder="https://t.me/jolditopup"
                    className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 4. Game Badge Toggles ('Hot' / 'New') */}
        <div className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl p-5 sm:p-6 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Tag className="w-4 h-4 text-[var(--primary-text)]" aria-hidden="true" />
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  Game Badges (&ldquo;Hot&rdquo; / &ldquo;New&rdquo;)
                </h2>
                <p className="text-xs text-slate-500">
                  Assign a Hot or New badge to highlight priority games ({activeBadgeCount} active).
                </p>
              </div>
            </div>

            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={form.showGameBadges}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    showGameBadges: e.target.checked,
                  }))
                }
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-200 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[var(--primary-color)]"></div>
              <span className="ml-2.5 text-xs font-bold text-slate-700">
                {form.showGameBadges ? 'Badges Visible' : 'Badges Hidden'}
              </span>
            </label>
          </div>

          <div className="relative max-w-sm">
            <label htmlFor="gen-badge-search" className="sr-only">
              Search games to assign badges
            </label>
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="gen-badge-search"
              type="text"
              value={badgeSearch}
              onChange={(e) => setBadgeSearch(e.target.value)}
              placeholder="Filter games for badges..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
            />
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 border border-[var(--card-border)] rounded-xl">
            {filteredGames.map((prod) => {
              const currentBadge: GameBadgeType =
                form.gameBadges?.[prod.id] ?? prod.badge ?? 'none';
              return (
                <div
                  key={prod.id}
                  className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 bg-[var(--card-bg)] hover:bg-[var(--surface-subtle)]/70"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      {prod.title}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {prod.categoryLabel}
                    </p>
                  </div>

                  <div
                    role="group"
                    aria-label={`Badge for ${prod.title}`}
                    className="inline-flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg shrink-0"
                  >
                    <button
                      type="button"
                      onClick={() => setBadgeForGame(prod.id, 'none')}
                      aria-pressed={currentBadge === 'none'}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer transition-colors ${
                        currentBadge === 'none'
                          ? 'bg-[var(--card-bg)] text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      None
                    </button>
                    <button
                      type="button"
                      onClick={() => setBadgeForGame(prod.id, 'hot')}
                      aria-pressed={currentBadge === 'hot'}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer transition-colors ${
                        currentBadge === 'hot'
                          ? 'bg-rose-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-rose-700'
                      }`}
                    >
                      <Flame className="w-3 h-3" aria-hidden="true" />
                      <span>Hot</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setBadgeForGame(prod.id, 'new')}
                      aria-pressed={currentBadge === 'new'}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer transition-colors ${
                        currentBadge === 'new'
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-emerald-700'
                      }`}
                    >
                      <Sparkles className="w-3 h-3" aria-hidden="true" />
                      <span>New</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </form>

      {/* 5. Policies & About Content Section */}
      <form
        onSubmit={handleSavePoliciesSubmit}
        aria-label="Policies and About Content"
        className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl p-5 sm:p-6 space-y-5 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--card-border)]">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-lg bg-[var(--primary-light)] text-[var(--primary-text)] flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
                Policies &amp; About Content
              </h2>
              <p className="text-xs text-slate-500">
                Edit Terms &amp; Conditions, Returns &amp; Refund, Privacy Policy, and About. Saved at{' '}
                <code className="font-mono-tabular">settings/policies</code>.
              </p>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingPolicies || !onSavePolicies}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] disabled:opacity-60 text-white text-xs font-semibold rounded-lg cursor-pointer shadow-xs"
          >
            {savingPolicies ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{savingPolicies ? 'Saving Policies...' : 'Save Policies & About'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {(['terms', 'refund', 'privacy', 'about'] as PolicyKey[]).map((key) => {
            const meta = POLICY_PAGE_META[key];
            const textareaId = `site-settings-policy-${key}`;
            return (
              <div
                key={key}
                className="p-4 rounded-xl border border-[var(--card-border)] bg-[var(--surface-subtle)]/60 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor={textareaId}
                    className="block text-xs font-bold text-slate-800"
                  >
                    {meta.title} ({meta.path})
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setPoliciesForm((prev) => ({
                        ...prev,
                        [key]: DEFAULT_POLICY_PAGES[key],
                      }))
                    }
                    className="text-[11px] font-semibold text-[var(--primary-text)] hover:text-[var(--primary-dark)] cursor-pointer"
                  >
                    Reset Default
                  </button>
                </div>
                <textarea
                  id={textareaId}
                  name={`policy-${key}`}
                  rows={6}
                  value={policiesForm[key]}
                  onChange={(e) =>
                    setPoliciesForm((prev) => ({
                      ...prev,
                      [key]: e.target.value,
                    }))
                  }
                  maxLength={15000}
                  placeholder={`Enter ${meta.title} content...`}
                  className="w-full px-3.5 py-2.5 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] leading-relaxed"
                />
                <p className="text-[11px] text-slate-500">
                  Key: <code className="font-mono-tabular">{key}</code> · {policiesForm[key].length}/15,000 chars
                </p>
              </div>
            );
          })}
        </div>

        {policiesError && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700"
          >
            {policiesError}
          </div>
        )}

        {policiesSuccess && (
          <div
            role="status"
            className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-center gap-2"
          >
            <Check className="w-4 h-4 shrink-0 text-emerald-600" aria-hidden="true" />
            <span>{policiesSuccess}</span>
          </div>
        )}
      </form>

      {/* 6. Global Game Description Editor */}
      <form
        onSubmit={handleSaveGameDescriptionSubmit}
        aria-label="Global Game Description Editor"
        className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl p-5 sm:p-6 space-y-5 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--card-border)]">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-lg bg-[var(--primary-light)] text-[var(--primary-text)] flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
                Game Description (Global Product Instructions)
              </h2>
              <p className="text-xs text-slate-500">
                Applied across every Game Order page by default unless overridden per game. Saved at{' '}
                <code className="font-mono-tabular">settings/gameDescription</code>.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setGameDescForm({
                  warningNote: DEFAULT_GAME_DESCRIPTION.warningNote ?? '',
                  content: DEFAULT_GAME_DESCRIPTION.content,
                })
              }
              className="inline-flex items-center gap-1 px-3 py-2 bg-[var(--card-bg)] border border-slate-300 hover:bg-[var(--surface-subtle)] text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset Default</span>
            </button>

            <button
              type="submit"
              disabled={savingGameDesc || !onSaveGameDescription}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] disabled:opacity-60 text-white text-xs font-semibold rounded-lg cursor-pointer shadow-xs"
            >
              {savingGameDesc ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>
                {savingGameDesc
                  ? 'Saving Description...'
                  : 'Save Game Description'}
              </span>
            </button>
          </div>
        </div>

        <div>
          <label
            htmlFor="site-settings-game-warning-note"
            className="flex items-center gap-1.5 text-xs font-bold text-slate-800 mb-1.5"
          >
            <AlertTriangle className="w-3.5 h-3.5 text-rose-600" aria-hidden="true" />
            <span>Red Warning Note (Shown above dropdown if filled)</span>
          </label>
          <input
            id="site-settings-game-warning-note"
            name="game-description-warning"
            type="text"
            value={gameDescForm.warningNote ?? ''}
            onChange={(e) =>
              setGameDescForm((prev) => ({
                ...prev,
                warningNote: e.target.value,
              }))
            }
            maxLength={300}
            placeholder="অর্ডার করার আগে অবশ্যই Description ভালোভাবে পড়ুন!"
            className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
          />
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="site-settings-game-description"
              className="block text-xs font-bold text-slate-800"
            >
              Global Description Content (Bengali / English — supports bold, links, lists)
            </label>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => applyGameDescFormatting('bold')}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-semibold rounded cursor-pointer"
              >
                <Bold className="w-3 h-3" aria-hidden="true" />
                <span>Bold</span>
              </button>
              <button
                type="button"
                onClick={() => applyGameDescFormatting('link')}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-semibold rounded cursor-pointer"
              >
                <Link2 className="w-3 h-3" aria-hidden="true" />
                <span>Link</span>
              </button>
              <button
                type="button"
                onClick={() => applyGameDescFormatting('ul')}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-semibold rounded cursor-pointer"
              >
                <List className="w-3 h-3" aria-hidden="true" />
                <span>Bullets</span>
              </button>
              <button
                type="button"
                onClick={() => applyGameDescFormatting('ol')}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-semibold rounded cursor-pointer"
              >
                <ListOrdered className="w-3 h-3" aria-hidden="true" />
                <span>Numbered</span>
              </button>
              <button
                type="button"
                onClick={() => applyGameDescFormatting('br')}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-semibold rounded cursor-pointer"
              >
                <span>Line Break</span>
              </button>
              <button
                type="button"
                onClick={() => setShowGameDescPreview((p) => !p)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded cursor-pointer ${
                  showGameDescPreview
                    ? 'bg-[var(--primary-color)] text-white'
                    : 'bg-[var(--primary-light)] text-[var(--primary-text)] hover:brightness-95'
                }`}
              >
                <Eye className="w-3 h-3" aria-hidden="true" />
                <span>{showGameDescPreview ? 'Hide Preview' : 'Preview'}</span>
              </button>
            </div>
          </div>

          <textarea
            ref={gameDescTextareaRef}
            id="site-settings-game-description"
            name="game-description-content"
            rows={7}
            value={gameDescForm.content}
            onChange={(e) =>
              setGameDescForm((prev) => ({
                ...prev,
                content: e.target.value,
              }))
            }
            maxLength={15000}
            placeholder="Enter global top-up rules and delivery instructions in Bengali or English..."
            className="w-full px-3.5 py-2.5 text-sm font-mono bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] leading-relaxed"
          />

          <p className="text-[11px] text-slate-500">
            {gameDescForm.content.length}/15,000 chars · Unsafe scripts or event handlers are stripped automatically before storefront display.
          </p>

          {showGameDescPreview && (
            <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--primary-accent-light)]">
                Storefront Dark Preview
              </p>
              {gameDescForm.warningNote?.trim() && (
                <div className="bg-rose-950/60 border border-rose-500/50 rounded-lg px-3 py-2 text-xs text-rose-200 font-medium">
                  {gameDescForm.warningNote}
                </div>
              )}
              <div
                className="text-sm text-slate-300 leading-relaxed space-y-2 [&_b]:font-bold [&_strong]:font-bold [&_b]:text-white [&_a]:text-[var(--primary-accent-light)] [&_a]:underline [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5"
                dangerouslySetInnerHTML={{
                  __html: sanitizeRichHtml(gameDescForm.content),
                }}
              />
            </div>
          )}
        </div>

        {gameDescError && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700"
          >
            {gameDescError}
          </div>
        )}

        {gameDescSuccess && (
          <div
            role="status"
            className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-center gap-2"
          >
            <Check className="w-4 h-4 shrink-0 text-emerald-600" aria-hidden="true" />
            <span>{gameDescSuccess}</span>
          </div>
        )}
      </form>
    </section>
  );
}
