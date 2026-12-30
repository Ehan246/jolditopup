import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  FileText,
  Info,
  Minus,
  Plus,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { onValue, ref } from 'firebase/database';
import { rtdb } from '../firebase';
import type {
  CartItem,
  FeedItem,
  GameDescriptionSettings,
  GeneralSettings,
  MfsChannel,
  OrderRecord,
  TopupPackage,
  TopupProduct,
} from '../types/store';
import {
  DEFAULT_GAME_DESCRIPTION,
  formatPackagePriceRange,
  getActiveSortedPackages,
  normalizeRealtimeGames,
  resolveGameBadge,
} from '../utils/adminLogic';
import { createCartItemFromSelection } from '../utils/cartLogic';
import { sanitizeRichHtml } from '../utils/htmlSanitizer';
import {
  calculateOrderTotal,
  formatBdt,
  validatePlayerInput,
} from '../utils/orderLogic';
import { ProductArtwork } from './ProductArtwork';

interface ProductOrderViewProps {
  product: TopupProduct;
  user: User | null;
  walletBalance: number;
  mfsChannels?: MfsChannel[];
  generalSettings?: GeneralSettings;
  gameDescriptionSettings?: GameDescriptionSettings;
  initialPackageId?: string;
  initialTab?: 'description' | 'additional';
  isBanned?: boolean;
  defaultPlayerUid?: string;
  onBack: () => void;
  onOrderCreated: (
    order: OrderRecord,
    feedItem: FeedItem,
    newWalletBalance?: number
  ) => void;
  onOrderError?: (message: string) => void;
  onGoToOrders: () => void;
  onGoToWallet: () => void;
  onRequestSignIn?: () => void;
  onAddToCart?: (item: CartItem) => void;
  onBuyNow?: (item: CartItem) => void;
  onGoToCart?: () => void;
}

export function ProductOrderView({
  product,
  user,
  generalSettings,
  gameDescriptionSettings,
  initialPackageId = '',
  initialTab = 'description',
  isBanned = false,
  defaultPlayerUid,
  onBack,
  onAddToCart,
  onBuyNow,
  onGoToCart,
}: ProductOrderViewProps) {
  const [liveGame, setLiveGame] = useState<TopupProduct | null>(null);
  const [packagesLoading, setPackagesLoading] = useState<boolean>(
    Boolean(product?.id)
  );
  const [activeTab, setActiveTab] = useState<'description' | 'additional'>(
    initialTab
  );

  useEffect(() => {
    setLiveGame(null);
    if (!product?.id) {
      setPackagesLoading(false);
      return;
    }
    setPackagesLoading(true);
    let settled = false;
    const settle = () => {
      if (!settled) {
        settled = true;
        setPackagesLoading(false);
      }
    };
    const fallbackTimer =
      typeof window !== 'undefined' ? window.setTimeout(settle, 2500) : null;

    const gameRef = ref(rtdb, `games/${product.id}`);
    const unsubscribe = onValue(
      gameRef,
      (snapshot) => {
        if (snapshot.exists()) {
          const raw = snapshot.val() as Record<string, unknown>;
          const normalizedList = normalizeRealtimeGames({ [product.id]: raw });
          if (normalizedList.length > 0) {
            const normalized = normalizedList[0];
            setLiveGame({
              ...product,
              ...normalized,
              title: raw?.title ? normalized.title : product.title,
              subtitle: raw?.subtitle ? normalized.subtitle : product.subtitle,
              categoryLabel: raw?.categoryLabel
                ? normalized.categoryLabel
                : product.categoryLabel,
              imageUrl: normalized.imageUrl ?? product.imageUrl,
              instructions:
                normalized.instructions && normalized.instructions.length > 0
                  ? normalized.instructions
                  : product.instructions,
              packages:
                normalized.packages.length > 0
                  ? normalized.packages
                  : product.packages,
            });
          }
        }
        settle();
      },
      (error) => {
        console.warn('Realtime game fetch error:', error);
        settle();
      }
    );
    return () => {
      if (fallbackTimer !== null && typeof window !== 'undefined') {
        window.clearTimeout(fallbackTimer);
      }
      unsubscribe();
    };
  }, [product]);

  const gameData = liveGame || product;
  const activePackages: TopupPackage[] = useMemo(
    () => getActiveSortedPackages(gameData.packages),
    [gameData.packages]
  );

  const minOrderBdt = Math.max(1, generalSettings?.minOrderAmountBdt ?? 1);
  const activeBadge = resolveGameBadge(gameData, generalSettings);
  const priceRangeText = useMemo(
    () => formatPackagePriceRange(activePackages.length > 0 ? activePackages : gameData.packages),
    [activePackages, gameData.packages]
  );

  const [selectedPkgId, setSelectedPkgId] = useState<string>(initialPackageId);
  const [quantity, setQuantity] = useState<number>(1);
  const [playerUid, setPlayerUid] = useState<string>(defaultPlayerUid ?? '');
  const [zoneId, setZoneId] = useState<string>('');
  const hasCustomFields = Boolean(
    gameData.inputFields && gameData.inputFields.length > 0
  );
  const [customValues, setCustomValues] = useState<Record<string, string>>({});

  const accountOptionsGroup = gameData.accountOptions;
  const hasAccountOptions = Boolean(
    accountOptionsGroup?.choices &&
      accountOptionsGroup.choices.length > 0 &&
      accountOptionsGroup.enabled !== false
  );
  const [selectedChoiceId, setSelectedChoiceId] = useState<string>(
    hasAccountOptions ? accountOptionsGroup!.choices[0]?.id ?? '' : ''
  );
  const [accountOptionValues, setAccountOptionValues] = useState<
    Record<string, string>
  >({});

  useEffect(() => {
    if (hasAccountOptions && accountOptionsGroup?.choices?.length) {
      setSelectedChoiceId((prev) => {
        const exists = accountOptionsGroup.choices.some((c) => c.id === prev);
        return exists ? prev : accountOptionsGroup.choices[0].id;
      });
    }
  }, [hasAccountOptions, accountOptionsGroup]);

  useEffect(() => {
    if (!selectedPkgId) return;
    const stillExists = activePackages.some((p) => p.id === selectedPkgId);
    if (!stillExists) {
      setSelectedPkgId('');
    }
  }, [activePackages, selectedPkgId]);

  const [customerName, setCustomerName] = useState<string>(
    user?.displayName || ''
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedPkg = useMemo(
    () => activePackages.find((p) => p.id === selectedPkgId) ?? null,
    [activePackages, selectedPkgId]
  );
  const isSelectedOutOfStock = Boolean(
    selectedPkg && selectedPkg.inStock === false
  );
  const totalBdt = selectedPkg ? calculateOrderTotal(selectedPkg, quantity) : 0;

  const warningNote = (
    gameDescriptionSettings?.warningNote ??
    DEFAULT_GAME_DESCRIPTION.warningNote ??
    ''
  ).trim();

  const effectiveRawDescription = useMemo(() => {
    const perGame = (gameData.description ?? '').trim();
    if (perGame) return perGame;
    const globalContent = (
      gameDescriptionSettings?.content ?? DEFAULT_GAME_DESCRIPTION.content
    ).trim();
    return globalContent;
  }, [gameData.description, gameDescriptionSettings?.content]);

  const sanitizedDescriptionHtml = useMemo(
    () => sanitizeRichHtml(effectiveRawDescription),
    [effectiveRawDescription]
  );

  const areRequiredFieldsFilled = (): boolean => {
    if (packagesLoading) return false;
    if (!selectedPkg || selectedPkg.inStock === false) return false;
    if (isBanned) return false;

    if (hasAccountOptions) {
      if (!selectedChoiceId) return false;
      const activeChoice = accountOptionsGroup?.choices.find(
        (c) => c.id === selectedChoiceId
      );
      if (!activeChoice) return false;
      for (const sf of activeChoice.fields) {
        if (sf.required && !accountOptionValues[sf.id]?.trim()) {
          return false;
        }
      }
      return true;
    }

    if (hasCustomFields) {
      for (const field of gameData.inputFields || []) {
        if (field.required && !customValues[field.id]?.trim()) {
          return false;
        }
      }
      return true;
    }

    if (!playerUid.trim()) return false;
    if (gameData.inputKind === 'uid_zone' && !zoneId.trim()) return false;

    const check = validatePlayerInput(gameData, playerUid, zoneId);
    return check.valid;
  };

  const isPlaceOrderDisabled = !areRequiredFieldsFilled();

  const buildValidatedCartItem = (): CartItem | null => {
    setErrorMsg(null);

    if (!selectedPkg) {
      setErrorMsg('Please select a package from "Choose an option" first.');
      return null;
    }

    if (selectedPkg.inStock === false) {
      setErrorMsg(
        `${selectedPkg.label} is currently out of stock. Select an available package.`
      );
      return null;
    }

    if (hasAccountOptions) {
      if (!selectedChoiceId) {
        setErrorMsg('Please select an account option.');
        return null;
      }
      const activeChoice = accountOptionsGroup!.choices.find(
        (c) => c.id === selectedChoiceId
      );
      if (activeChoice) {
        for (const sf of activeChoice.fields) {
          if (sf.required && !accountOptionValues[sf.id]?.trim()) {
            setErrorMsg(
              `Field "${sf.label}" is required for ${activeChoice.label}.`
            );
            return null;
          }
        }
      }
    } else if (hasCustomFields) {
      for (const field of gameData.inputFields!) {
        if (field.required && !customValues[field.id]?.trim()) {
          setErrorMsg(`Field "${field.label}" is required.`);
          return null;
        }
      }
    } else {
      const playerCheck = validatePlayerInput(gameData, playerUid, zoneId);
      if (!playerCheck.valid) {
        setErrorMsg(playerCheck.error ?? 'Check your account details.');
        return null;
      }
    }

    const activeChoice = hasAccountOptions
      ? accountOptionsGroup!.choices.find((c) => c.id === selectedChoiceId)
      : null;

    const orderDetails =
      hasAccountOptions && activeChoice
        ? {
            [accountOptionsGroup!.groupLabel || 'Account Type']:
              activeChoice.label,
            ...Object.fromEntries(
              activeChoice.fields.map((sf) => [
                sf.label,
                accountOptionValues[sf.id] ?? '',
              ])
            ),
          }
        : hasCustomFields
          ? Object.fromEntries(
              gameData.inputFields!.map((f) => [
                f.label,
                customValues[f.id] ?? '',
              ])
            )
          : undefined;

    const primaryUid =
      hasAccountOptions && activeChoice
        ? Object.values(accountOptionValues)[0] || activeChoice.label
        : hasCustomFields
          ? Object.values(customValues)[0] || 'Custom Account'
          : playerUid;

    return createCartItemFromSelection({
      product: gameData,
      pkg: selectedPkg,
      quantity,
      playerUid: primaryUid,
      zoneId: hasCustomFields || hasAccountOptions ? '' : zoneId,
      customerName: customerName.trim() || user?.displayName || undefined,
      orderDetails,
    });
  };

  const handlePlaceOrder = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg(null);

    const item = buildValidatedCartItem();
    if (!item) return;

    if (onBuyNow) {
      onBuyNow(item);
    } else {
      onAddToCart?.(item);
      onGoToCart?.();
    }
  };

  const requiredFieldSummary = hasAccountOptions
    ? accountOptionsGroup!.groupLabel || 'Account Login'
    : hasCustomFields
      ? gameData.inputFields!.map((f) => f.label).join(', ')
      : gameData.inputKind === 'uid_zone'
        ? `${gameData.inputLabel} & ${gameData.secondaryInputLabel ?? 'Zone ID'}`
        : gameData.inputLabel;

  return (
    <section
      aria-label={`${gameData.title} order form`}
      className="space-y-6 text-slate-100"
    >
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-300 hover:text-[var(--primary-accent-light)] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to All Top-Ups</span>
        </button>
      </div>

      {/* COD Seller Bangladesh Style Dark Product Order Box */}
      <div className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-5 sm:p-6 lg:p-7 shadow-xl">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Left Column: Artwork & Trust Facts */}
          <div className="lg:col-span-5 space-y-4">
            <ProductArtwork
              product={gameData}
              badge={activeBadge}
              className="w-full aspect-[4/3] rounded-xl border border-[var(--card-border-dark)]"
            />

            <div className="bg-slate-950/80 border border-[var(--card-border-dark)] rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-400">Category</span>
                <span className="font-semibold text-slate-200">
                  {gameData.categoryLabel}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-400">Delivery Speed</span>
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-400">
                  <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                  {gameData.deliverySpeed}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-400">Active Options</span>
                <span className="font-mono-tabular font-semibold text-[var(--primary-accent-light)]">
                  {activePackages.length} packages
                </span>
              </div>
              <div className="pt-2 border-t border-[var(--card-border-dark)] flex items-center gap-2 text-xs text-slate-300">
                <ShieldCheck
                  className="w-4 h-4 text-emerald-400 shrink-0"
                  aria-hidden="true"
                />
                <span>পেমেন্ট ভেরিফিকেশনের পর সরাসরি আইডিতে ডেলিভারি</span>
              </div>
            </div>
          </div>

          {/* Right Column: Price Range, Warning, Choose an Option Dropdown & Account Inputs */}
          <form
            onSubmit={handlePlaceOrder}
            className="lg:col-span-7 space-y-5"
          >
            <div className="space-y-1.5 border-b border-[var(--card-border-dark)] pb-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--primary-accent-light)]">
                {gameData.categoryLabel}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight">
                {gameData.title}
              </h1>
              <p
                data-testid="product-price-range"
                className="font-mono-tabular text-xl sm:text-2xl font-bold text-emerald-400 pt-1"
              >
                {priceRangeText}
              </p>
              {gameData.subtitle && (
                <p className="text-xs sm:text-sm text-slate-400">
                  {gameData.subtitle}
                </p>
              )}
            </div>

            {warningNote && (
              <div
                role="note"
                className="bg-rose-950/60 border border-rose-500/50 rounded-xl px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm font-medium text-rose-200"
              >
                <AlertTriangle
                  className="w-4 h-4 text-rose-400 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{warningNote}</span>
              </div>
            )}

            {/* Package Dropdown: "Choose an option" */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="package-option-select"
                  className="block text-sm font-semibold text-slate-200"
                >
                  Choose an option <span className="text-rose-400">*</span>
                </label>
                {selectedPkgId && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPkgId('');
                      setErrorMsg(null);
                    }}
                    className="text-xs font-medium text-slate-400 hover:text-[var(--primary-accent-light)] underline cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>

              {packagesLoading ? (
                <div
                  role="status"
                  aria-live="polite"
                  aria-busy="true"
                  className="p-3.5 rounded-xl bg-[var(--page-bg-dark)] border theme-skeleton-border space-y-2.5"
                >
                  <span className="sr-only">Loading packages...</span>
                  <div className="h-11 w-full rounded-lg theme-skeleton animate-pulse motion-reduce:animate-none" />
                  <div className="h-4 w-44 rounded theme-skeleton animate-pulse motion-reduce:animate-none" />
                </div>
              ) : activePackages.length === 0 ? (
                <div className="p-4 rounded-xl bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] text-xs text-slate-400">
                  No active packages are currently available for this service.
                </div>
              ) : (
                <div className="relative">
                  <select
                    id="package-option-select"
                    aria-label="Choose an option"
                    value={selectedPkgId}
                    onChange={(e) => {
                      setSelectedPkgId(e.target.value);
                      setErrorMsg(null);
                    }}
                    className="w-full appearance-none pl-4 pr-10 py-3 text-sm font-semibold bg-[var(--page-bg-dark)] border border-slate-700 hover:border-[var(--primary-border)]/70 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] focus:border-[var(--primary-color)] cursor-pointer"
                  >
                    <option value="">Choose an option</option>
                    {activePackages.map((pkg) => {
                      const outOfStock = pkg.inStock === false;
                      return (
                        <option
                          key={pkg.id}
                          value={pkg.id}
                          disabled={outOfStock}
                        >
                          {pkg.label} - {formatBdt(pkg.priceBdt)}
                          {outOfStock ? ' (Out of Stock)' : ''}
                        </option>
                      );
                    })}
                  </select>
                  <ChevronDown
                    className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                </div>
              )}

              {selectedPkg && (
                <div className="p-3.5 rounded-xl bg-slate-950/90 border border-[var(--primary-border)]/40 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {selectedPkg.imageUrl ? (
                      <img
                        src={selectedPkg.imageUrl}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-8 h-8 rounded-lg object-cover border border-slate-700 shrink-0"
                      />
                    ) : (
                      <CheckCircle2
                        className="w-4 h-4 text-emerald-400 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">
                        {selectedPkg.label}
                      </p>
                      {selectedPkg.unitAmount && (
                        <p className="text-[11px] text-slate-400 truncate">
                          {selectedPkg.unitAmount}
                        </p>
                      )}
                    </div>
                  </div>
                  <span className="font-mono-tabular text-base font-bold text-emerald-400 shrink-0">
                    {formatBdt(selectedPkg.priceBdt)}
                  </span>
                </div>
              )}
            </div>

            {/* Account & Player Info */}
            <div className="bg-slate-950/75 border border-[var(--card-border-dark)] rounded-xl p-4 sm:p-5 space-y-4">
              <h2 className="font-display text-sm sm:text-base font-bold text-white">
                Account &amp; Player Info
              </h2>

              {hasAccountOptions ? (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <p
                      id="account-option-label"
                      className="block text-xs sm:text-sm font-semibold text-slate-200"
                    >
                      {accountOptionsGroup!.groupLabel || 'Select Account Type'}{' '}
                      <span className="text-rose-400">*</span>
                    </p>

                    <div
                      className="grid grid-cols-2 sm:grid-cols-3 gap-2"
                      role="radiogroup"
                      aria-labelledby="account-option-label"
                    >
                      {accountOptionsGroup!.choices.map((choice) => {
                        const isSelected = selectedChoiceId === choice.id;
                        return (
                          <button
                            key={choice.id}
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            onClick={() => {
                              setSelectedChoiceId(choice.id);
                              setAccountOptionValues({});
                            }}
                            className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold text-left transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                              isSelected
                                ? 'border-[var(--primary-border)] bg-[var(--primary-color)]/20 text-white ring-1 ring-[var(--primary-color)]'
                                : 'border-slate-700 bg-[var(--card-bg-dark)] hover:border-slate-600 text-slate-300'
                            }`}
                          >
                            <span className="truncate">{choice.label}</span>
                            <span
                              className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                                isSelected
                                  ? 'border-[var(--primary-border)] bg-[var(--primary-color)]'
                                  : 'border-slate-600 bg-[var(--page-bg-dark)]'
                              }`}
                            >
                              {isSelected && (
                                <span className="w-1.5 h-1.5 rounded-full bg-white" />
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {(() => {
                    const activeChoice = accountOptionsGroup!.choices.find(
                      (c) => c.id === selectedChoiceId
                    );
                    if (!activeChoice) return null;
                    if (!activeChoice.fields || activeChoice.fields.length === 0) {
                      return (
                        <p className="text-xs text-slate-400 italic py-1">
                          No additional credentials required for {activeChoice.label}.
                        </p>
                      );
                    }
                    return (
                      <div className="space-y-3 pt-3 border-t border-[var(--card-border-dark)]">
                        <p className="text-xs font-medium text-slate-400">
                          Required details for{' '}
                          <strong className="text-white">
                            {activeChoice.label}
                          </strong>
                          :
                        </p>
                        {activeChoice.fields.map((sf) => {
                          const val = accountOptionValues[sf.id] ?? '';
                          return (
                            <div key={sf.id}>
                              <label
                                htmlFor={`subfield-${sf.id}`}
                                className="block text-xs sm:text-sm font-medium text-slate-200 mb-1"
                              >
                                {sf.label}{' '}
                                {sf.required && (
                                  <span className="text-rose-400">*</span>
                                )}
                              </label>
                              <input
                                id={`subfield-${sf.id}`}
                                type={
                                  sf.type === 'password'
                                    ? 'password'
                                    : sf.type === 'number'
                                      ? 'number'
                                      : 'text'
                                }
                                autoComplete={sf.type === 'password' ? 'new-password' : 'off'}
                                value={val}
                                onChange={(e) =>
                                  setAccountOptionValues((prev) => ({
                                    ...prev,
                                    [sf.id]: e.target.value,
                                  }))
                                }
                                placeholder={`Enter ${sf.label}`}
                                className="w-full px-3.5 py-2.5 text-sm bg-[var(--card-bg-dark)] border border-slate-700 text-white placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] focus:border-[var(--primary-color)]"
                              />
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              ) : hasCustomFields ? (
                <div className="space-y-4">
                  {gameData.inputFields!.map((field) => {
                    const val = customValues[field.id] ?? '';
                    const options = field.optionsString
                      ? field.optionsString
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean)
                      : [];

                    return (
                      <div key={field.id}>
                        <label
                          htmlFor={`custom-field-${field.id}`}
                          className="block text-sm font-medium text-slate-200 mb-1.5"
                        >
                          {field.label}{' '}
                          {field.required && (
                            <span className="text-rose-400">*</span>
                          )}
                        </label>

                        {field.type === 'radio' && options.length > 0 ? (
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            {options.map((opt) => {
                              const isSelected = val === opt;
                              return (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() =>
                                    setCustomValues((prev) => ({
                                      ...prev,
                                      [field.id]: opt,
                                    }))
                                  }
                                  className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold text-left transition-colors cursor-pointer ${
                                    isSelected
                                      ? 'border-[var(--primary-border)] bg-[var(--primary-color)]/20 text-white ring-1 ring-[var(--primary-color)]'
                                      : 'border-slate-700 bg-[var(--card-bg-dark)] hover:border-slate-600 text-slate-300'
                                  }`}
                                >
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <input
                            id={`custom-field-${field.id}`}
                            type={
                              field.type === 'password'
                                ? 'password'
                                : field.type === 'number'
                                  ? 'number'
                                  : 'text'
                            }
                            autoComplete={field.type === 'password' ? 'new-password' : 'off'}
                            value={val}
                            onChange={(e) =>
                              setCustomValues((prev) => ({
                                ...prev,
                                [field.id]: e.target.value,
                              }))
                            }
                            placeholder={`Enter ${field.label}`}
                            className="w-full px-3.5 py-2.5 text-sm bg-[var(--card-bg-dark)] border border-slate-700 text-white placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] focus:border-[var(--primary-color)]"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div
                    className={
                      gameData.inputKind === 'uid_zone' ? '' : 'sm:col-span-2'
                    }
                  >
                    <label
                      htmlFor="player-uid-input"
                      className="block text-sm font-medium text-slate-200 mb-1.5"
                    >
                      {gameData.inputLabel}{' '}
                      <span className="text-rose-400">*</span>
                    </label>
                    <input
                      id="player-uid-input"
                      type="text"
                      value={playerUid}
                      onChange={(e) => setPlayerUid(e.target.value)}
                      placeholder={gameData.inputPlaceholder}
                      className="w-full px-3.5 py-2.5 text-sm font-mono-tabular bg-[var(--card-bg-dark)] border border-slate-700 text-white placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] focus:border-[var(--primary-color)]"
                    />
                  </div>

                  {gameData.inputKind === 'uid_zone' && (
                    <div>
                      <label
                        htmlFor="zone-id-input"
                        className="block text-sm font-medium text-slate-200 mb-1.5"
                      >
                        {gameData.secondaryInputLabel ?? 'Zone ID'}{' '}
                        <span className="text-rose-400">*</span>
                      </label>
                      <input
                        id="zone-id-input"
                        type="text"
                        value={zoneId}
                        onChange={(e) => setZoneId(e.target.value)}
                        placeholder={
                          gameData.secondaryInputPlaceholder ?? 'e.g. 2094'
                        }
                        className="w-full px-3.5 py-2.5 text-sm font-mono-tabular bg-[var(--card-bg-dark)] border border-slate-700 text-white placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] focus:border-[var(--primary-color)]"
                      />
                    </div>
                  )}
                </div>
              )}

              <div>
                <label
                  htmlFor="customer-name-input"
                  className="block text-xs sm:text-sm font-medium text-slate-300 mb-1.5"
                >
                  Your Name (for receipt, optional)
                </label>
                <input
                  id="customer-name-input"
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Enter your name"
                  className="w-full px-3.5 py-2.5 text-sm bg-[var(--card-bg-dark)] border border-slate-700 text-white placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] focus:border-[var(--primary-color)]"
                />
              </div>
            </div>

            {/* Quantity + Total Payable + Place Order */}
            <div className="bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] rounded-xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <span className="text-xs sm:text-sm font-medium text-slate-300">
                    Quantity
                  </span>
                  <div className="inline-flex items-center border border-slate-700 bg-[var(--card-bg-dark)] rounded-lg">
                    <button
                      type="button"
                      aria-label="Decrease quantity"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      className="p-2 text-slate-300 hover:bg-slate-800 rounded-l-lg cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <span className="px-3.5 text-sm font-mono-tabular font-bold text-white">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase quantity"
                      onClick={() => setQuantity((q) => Math.min(5, q + 1))}
                      className="p-2 text-slate-300 hover:bg-slate-800 rounded-r-lg cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="text-right">
                  <p className="text-[11px] uppercase tracking-wider text-slate-400">
                    Total Payable
                  </p>
                  <p
                    data-testid="product-total-payable"
                    className="font-mono-tabular text-2xl font-bold text-emerald-400"
                  >
                    {formatBdt(totalBdt)}
                  </p>
                </div>
              </div>

              {minOrderBdt > 1 && (
                <p className="text-[11px] font-mono-tabular text-slate-400">
                  Minimum order amount: {formatBdt(minOrderBdt)}
                </p>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-rose-950/70 border border-rose-500/50 text-xs font-medium text-rose-200"
                >
                  {errorMsg}
                </div>
              )}

              {isBanned && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-rose-950/70 border border-rose-500/50 text-xs font-semibold text-rose-200"
                >
                  Account suspended. Placing orders is disabled.
                </div>
              )}

              <button
                type="submit"
                data-testid="product-place-order-btn"
                disabled={isPlaceOrderDisabled}
                className="w-full py-3.5 px-5 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-bold rounded-xl transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-color)] focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 shadow-lg"
              >
                {packagesLoading
                  ? 'Loading Packages...'
                  : !selectedPkg
                    ? 'Choose an option to Order'
                    : isSelectedOutOfStock
                      ? 'Out of Stock'
                      : `Place Order (${formatBdt(totalBdt)})`}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Tabbed Description & Additional Information Section */}
      <div className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl overflow-hidden shadow-xl">
        <div
          role="tablist"
          aria-label="Product details tabs"
          className="flex border-b border-[var(--card-border-dark)] bg-slate-950/60"
        >
          <button
            type="button"
            role="tab"
            id="tab-description"
            aria-selected={activeTab === 'description'}
            aria-controls="panel-description"
            onClick={() => setActiveTab('description')}
            className={`inline-flex items-center gap-2 px-5 sm:px-6 py-3.5 text-xs sm:text-sm font-bold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'description'
                ? 'border-[var(--primary-border)] text-white bg-[var(--card-bg-dark)]'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <FileText className="w-4 h-4" aria-hidden="true" />
            <span>Description</span>
          </button>

          <button
            type="button"
            role="tab"
            id="tab-additional"
            aria-selected={activeTab === 'additional'}
            aria-controls="panel-additional"
            onClick={() => setActiveTab('additional')}
            className={`inline-flex items-center gap-2 px-5 sm:px-6 py-3.5 text-xs sm:text-sm font-bold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'additional'
                ? 'border-[var(--primary-border)] text-white bg-[var(--card-bg-dark)]'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Info className="w-4 h-4" aria-hidden="true" />
            <span>Additional information</span>
          </button>
        </div>

        <div className="p-5 sm:p-7">
          {activeTab === 'description' ? (
            <div
              role="tabpanel"
              id="panel-description"
              aria-labelledby="tab-description"
              className="space-y-5"
            >
              <div
                data-testid="product-rich-description"
                className="text-sm text-slate-300 leading-relaxed space-y-2 [&_b]:font-bold [&_strong]:font-bold [&_b]:text-white [&_strong]:text-white [&_a]:text-[var(--primary-accent-light)] [&_a]:underline hover:[&_a]:text-[var(--primary-light)] [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:space-y-1.5 [&_li]:text-slate-300 [&_h3]:text-base [&_h3]:font-bold [&_h3]:text-white [&_h3]:mt-4 [&_h3]:mb-2 [&_h4]:text-sm [&_h4]:font-bold [&_h4]:text-white [&_h4]:mt-3 [&_h4]:mb-1 [&_blockquote]:border-l-2 [&_blockquote]:border-[var(--primary-border)] [&_blockquote]:pl-3 [&_blockquote]:text-slate-300"
                dangerouslySetInnerHTML={{ __html: sanitizedDescriptionHtml }}
              />

              {gameData.instructions && gameData.instructions.length > 0 && (
                <div className="pt-4 border-t border-[var(--card-border-dark)] space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Service Notes ({gameData.title})
                  </p>
                  <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm text-slate-300">
                    {gameData.instructions.map((rule, idx) => (
                      <li key={idx}>{rule}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : (
            <div
              role="tabpanel"
              id="panel-additional"
              aria-labelledby="tab-additional"
              className="overflow-x-auto"
            >
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <tbody className="divide-y divide-slate-800">
                  <tr>
                    <th className="py-3 pr-4 font-semibold text-slate-400 w-44">
                      Game / Service
                    </th>
                    <td className="py-3 text-slate-100 font-medium">
                      {gameData.title}
                    </td>
                  </tr>
                  <tr>
                    <th className="py-3 pr-4 font-semibold text-slate-400">
                      Category
                    </th>
                    <td className="py-3 text-slate-100">
                      {gameData.categoryLabel}
                    </td>
                  </tr>
                  <tr>
                    <th className="py-3 pr-4 font-semibold text-slate-400">
                      Delivery Speed
                    </th>
                    <td className="py-3 text-emerald-400 font-semibold">
                      {gameData.deliverySpeed}
                    </td>
                  </tr>
                  <tr>
                    <th className="py-3 pr-4 font-semibold text-slate-400">
                      Required Info
                    </th>
                    <td className="py-3 text-slate-100">
                      {requiredFieldSummary}
                    </td>
                  </tr>
                  <tr>
                    <th className="py-3 pr-4 font-semibold text-slate-400">
                      Available Options
                    </th>
                    <td className="py-3 text-slate-100 font-mono-tabular">
                      {activePackages.length} active packages
                    </td>
                  </tr>
                  <tr>
                    <th className="py-3 pr-4 font-semibold text-slate-400">
                      Price Range
                    </th>
                    <td className="py-3 text-emerald-400 font-mono-tabular font-bold">
                      {priceRangeText}
                    </td>
                  </tr>
                  <tr>
                    <th className="py-3 pr-4 font-semibold text-slate-400">
                      Payment Methods
                    </th>
                    <td className="py-3 text-slate-200">
                      bKash, Nagad, Rocket, Upay &amp; Joldi Wallet
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
