import { useMemo, useRef, useState } from 'react';
import {
  Check,
  Edit3,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Package,
  Plus,
  Search,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { uploadGameIconToCloudinary } from '../../services/cloudinaryService';
import { DEFAULT_CATEGORIES } from '../../data/catalog';
import type {
  AccountOptionGroup,
  AccountOptionChoice,
  AccountOptionSubField,
  CategoryId,
  CustomFieldType,
  CustomInputField,
  InputKind,
  StoreCategory,
  TopupProduct,
} from '../../types/store';
import {
  slugifyTitle,
  validateAdminGameInput,
} from '../../utils/adminLogic';
import { validateBannerImageFile } from '../../utils/bannerImage';

interface AdminCatalogSectionProps {
  products: TopupProduct[];
  categories?: StoreCategory[];
  isCloudBacked: boolean;
  onSaveProduct: (product: TopupProduct) => Promise<void>;
  onDeleteProduct: (productId: string) => Promise<void>;
  onManagePackages?: (productId: string) => void;
}

interface GameFormState {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  category: CategoryId;
  categoryLabel: string;
  imageUrl: string;
  deliverySpeed: string;
  inputKind: InputKind;
  inputLabel: string;
  inputPlaceholder: string;
  isActive: boolean;
  inputFields: CustomInputField[];
  accountOptions: AccountOptionGroup;
}

export function AdminCatalogSection({
  products,
  categories,
  isCloudBacked,
  onSaveProduct,
  onDeleteProduct,
  onManagePackages,
}: AdminCatalogSectionProps) {
  const categoryOptions = useMemo(() => {
    const base =
      categories && categories.length > 0 ? categories : DEFAULT_CATEGORIES;
    return [...base]
      .filter((c) => c.slug.toLowerCase() !== 'all' && c.id.toLowerCase() !== 'all')
      .sort((a, b) => a.order - b.order);
  }, [categories]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [gameModalOpen, setGameModalOpen] = useState<boolean>(false);
  const [editingGameId, setEditingGameId] = useState<string | null>(null);
  const [gameForm, setGameForm] = useState<GameFormState>({
    id: '',
    title: '',
    subtitle: '',
    description: '',
    category: 'games',
    categoryLabel: 'All Games',
    imageUrl: '',
    deliverySpeed: '~15 Sec Auto',
    inputKind: 'uid',
    inputLabel: 'Player UID',
    inputPlaceholder: 'Enter Player UID',
    isActive: true,
    inputFields: [],
    accountOptions: {
      enabled: false,
      groupLabel: 'Select Account Type',
      choices: [],
    },
  });

  const [tempFieldLabel, setTempFieldLabel] = useState<string>('');
  const [tempFieldType, setTempFieldType] = useState<CustomFieldType>('text');
  const [tempFieldRequired, setTempFieldRequired] = useState<boolean>(true);
  const [tempFieldOptions, setTempFieldOptions] = useState<string>('');

  const [newChoiceLabel, setNewChoiceLabel] = useState<string>('');
  const [activeChoiceId, setActiveChoiceId] = useState<string | null>(null);
  const [newSubLabel, setNewSubLabel] = useState<string>('');
  const [newSubType, setNewSubType] = useState<CustomFieldType>('text');
  const [newSubRequired, setNewSubRequired] = useState<boolean>(true);

  const [gameIconUploading, setGameIconUploading] = useState<boolean>(false);
  const [gameIconDragOver, setGameIconDragOver] = useState<boolean>(false);
  const gameIconFileRef = useRef<HTMLInputElement | null>(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.categoryLabel.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q)
    );
  }, [products, searchQuery]);

  const openAddGameModal = () => {
    setErrorMsg(null);
    setEditingGameId(null);
    const defaultCat =
      categoryOptions.find((c) => c.slug === 'games') ??
      categoryOptions.find((c) => c.isActive !== false) ??
      categoryOptions[0];
    setGameForm({
      id: '',
      title: '',
      subtitle: 'Fast automated delivery in Bangladesh',
      description: '',
      category: defaultCat?.slug ?? 'games',
      categoryLabel: defaultCat?.name ?? 'All Games',
      imageUrl: '',
      deliverySpeed: '~15 Sec Auto',
      inputKind: 'uid',
      inputLabel: 'Player UID',
      inputPlaceholder: 'Enter Player UID',
      isActive: true,
      inputFields: [],
      accountOptions: {
        enabled: false,
        groupLabel: 'Select Account Type',
        choices: [],
      },
    });
    setTempFieldLabel('');
    setTempFieldOptions('');
    setNewChoiceLabel('');
    setActiveChoiceId(null);
    setGameModalOpen(true);
  };

  const openEditGameModal = (prod: TopupProduct) => {
    setErrorMsg(null);
    setEditingGameId(prod.id);
    setGameForm({
      id: prod.id,
      title: prod.title,
      subtitle: prod.subtitle,
      description: prod.description ?? '',
      category: prod.category,
      categoryLabel: prod.categoryLabel,
      imageUrl: prod.imageUrl ?? '',
      deliverySpeed: prod.deliverySpeed,
      inputKind: prod.inputKind,
      inputLabel: prod.inputLabel,
      inputPlaceholder: prod.inputPlaceholder,
      isActive: prod.isActive !== false,
      inputFields: prod.inputFields ?? [],
      accountOptions: prod.accountOptions ?? {
        enabled: false,
        groupLabel: 'Select Account Type',
        choices: [],
      },
    });
    setTempFieldLabel('');
    setTempFieldOptions('');
    setNewChoiceLabel('');
    setActiveChoiceId(null);
    setGameModalOpen(true);
  };

  const handleAddAccountChoice = () => {
    if (!newChoiceLabel.trim()) return;
    const choiceId = `choice_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setGameForm((prev) => ({
      ...prev,
      accountOptions: {
        ...prev.accountOptions,
        enabled: true,
        choices: [
          ...prev.accountOptions.choices,
          { id: choiceId, label: newChoiceLabel.trim(), fields: [] },
        ],
      },
    }));
    setNewChoiceLabel('');
    setActiveChoiceId(choiceId);
  };

  const handleRemoveAccountChoice = (choiceId: string) => {
    setGameForm((prev) => ({
      ...prev,
      accountOptions: {
        ...prev.accountOptions,
        choices: prev.accountOptions.choices.filter((c) => c.id !== choiceId),
      },
    }));
    if (activeChoiceId === choiceId) setActiveChoiceId(null);
  };

  const handleAddSubField = (choiceId: string) => {
    if (!newSubLabel.trim()) return;
    const sfId = `sf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setGameForm((prev) => ({
      ...prev,
      accountOptions: {
        ...prev.accountOptions,
        choices: prev.accountOptions.choices.map((c) =>
          c.id === choiceId
            ? {
                ...c,
                fields: [
                  ...c.fields,
                  {
                    id: sfId,
                    label: newSubLabel.trim(),
                    type: newSubType,
                    required: newSubRequired,
                  },
                ],
              }
            : c
        ),
      },
    }));
    setNewSubLabel('');
  };

  const handleRemoveSubField = (choiceId: string, sfId: string) => {
    setGameForm((prev) => ({
      ...prev,
      accountOptions: {
        ...prev.accountOptions,
        choices: prev.accountOptions.choices.map((c) =>
          c.id === choiceId
            ? {
                ...c,
                fields: c.fields.filter((sf) => sf.id !== sfId),
              }
            : c
        ),
      },
    }));
  };

  const handleAddCustomField = () => {
    if (!tempFieldLabel.trim()) return;
    const newField: CustomInputField = {
      id: `f_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label: tempFieldLabel.trim(),
      type: tempFieldType,
      required: tempFieldRequired,
      optionsString: tempFieldType === 'radio' ? tempFieldOptions.trim() : undefined,
    };
    setGameForm((prev) => ({
      ...prev,
      inputFields: [...(prev.inputFields ?? []), newField],
    }));
    setTempFieldLabel('');
    setTempFieldOptions('');
  };

  const handleRemoveCustomField = (fieldId: string) => {
    setGameForm((prev) => ({
      ...prev,
      inputFields: (prev.inputFields ?? []).filter((f) => f.id !== fieldId),
    }));
  };

  const handleGameIconFileSelect = async (file: File) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    const check = validateBannerImageFile(file);
    if (!check.valid) {
      setErrorMsg(check.error ?? 'Invalid game icon image file.');
      return;
    }

    setGameIconUploading(true);
    try {
      const uploaded = await uploadGameIconToCloudinary(file);
      setGameForm((prev) => ({
        ...prev,
        imageUrl: uploaded.imageUrl,
      }));
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to upload game icon to Cloudinary.'
      );
    } finally {
      setGameIconUploading(false);
      if (gameIconFileRef.current) gameIconFileRef.current.value = '';
    }
  };

  const handleSaveGame = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (gameIconUploading) {
      setErrorMsg('Wait for the game icon upload to finish.');
      return;
    }

    const check = validateAdminGameInput(
      gameForm.title,
      gameForm.categoryLabel,
      gameForm.imageUrl
    );
    if (!check.valid) {
      setErrorMsg(check.error ?? 'Check game fields.');
      return;
    }

    const existing = editingGameId
      ? products.find((p) => p.id === editingGameId)
      : undefined;

    const newId = existing?.id || slugifyTitle(gameForm.title);
    const duplicate = !existing && products.some((p) => p.id === newId);
    const finalId = duplicate ? `${newId}-${Date.now().toString().slice(-4)}` : newId;

    const payload: TopupProduct = existing
      ? {
          ...existing,
          title: gameForm.title.trim(),
          subtitle: gameForm.subtitle.trim() || existing.subtitle,
          description: gameForm.description.trim() || undefined,
          category: gameForm.category,
          categoryLabel: gameForm.categoryLabel.trim(),
          imageUrl: gameForm.imageUrl.trim() || undefined,
          deliverySpeed: gameForm.deliverySpeed.trim() || 'Instant',
          inputKind: gameForm.inputKind,
          inputLabel: gameForm.inputLabel.trim() || 'Player UID',
          inputPlaceholder: gameForm.inputPlaceholder.trim() || 'Enter ID',
          inputFields: gameForm.inputFields,
          accountOptions: gameForm.accountOptions,
          isActive: gameForm.isActive,
        }
      : {
          id: finalId,
          slug: finalId,
          title: gameForm.title.trim(),
          subtitle: gameForm.subtitle.trim() || 'Instant digital top-up',
          description: gameForm.description.trim() || undefined,
          category: gameForm.category,
          categoryLabel: gameForm.categoryLabel.trim(),
          deliverySpeed: gameForm.deliverySpeed.trim() || 'Instant',
          inputKind: gameForm.inputKind,
          inputLabel: gameForm.inputLabel.trim() || 'Player UID',
          inputPlaceholder: gameForm.inputPlaceholder.trim() || 'Enter ID',
          inputFields: gameForm.inputFields,
          accountOptions: gameForm.accountOptions,
          imageUrl: gameForm.imageUrl.trim() || undefined,
          accentFrom: '#4f46e5',
          accentTo: '#7c3aed',
          iconKey: 'gamepad',
          isActive: gameForm.isActive,
          sortOrder: products.length,
          instructions: [
            `Enter your exact ${gameForm.inputLabel.trim() || 'Player ID'}.`,
            'Complete payment via bKash, Nagad, Rocket, or Joldi Wallet.',
          ],
          packages: [
            {
              id: `${finalId}-starter`,
              label: 'Starter Pack',
              priceBdt: 100,
              unitAmount: '100 Units',
              popular: true,
              isActive: true,
            },
          ],
        };

    setSavingId(finalId);
    try {
      await onSaveProduct(payload);
      setGameModalOpen(false);
      setSuccessMsg(
        existing ? `Updated ${payload.title}.` : `Added ${payload.title} to catalog.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save game.');
    } finally {
      setSavingId(null);
    }
  };

  const handleToggleGameActive = async (prod: TopupProduct) => {
    setErrorMsg(null);
    setSavingId(prod.id);
    try {
      await onSaveProduct({
        ...prod,
        isActive: prod.isActive === false,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to toggle game.');
    } finally {
      setSavingId(null);
    }
  };

  const handleDeleteGame = async (productId: string) => {
    setErrorMsg(null);
    setSavingId(productId);
    try {
      await onDeleteProduct(productId);
      setConfirmDeleteId(null);
      setSuccessMsg('Game deleted from catalog.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete game.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <section aria-label="Games and Catalog Management" className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Games &amp; Packs Management
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Add, edit, delete, or toggle games and services synced live under Firebase Realtime Database <code className="font-mono-tabular">games</code>. Click a game&apos;s pack badge to manage its packages.{' '}
            {!isCloudBacked && 'First edit automatically seeds the catalog.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:w-60">
            <label htmlFor="admin-catalog-search" className="sr-only">
              Search games
            </label>
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="admin-catalog-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search games..."
              className="w-full pl-9 pr-8 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear game search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={openAddGameModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add Game</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700"
        >
          {errorMsg}
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-center gap-2"
        >
          <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Games List */}
      <div className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[var(--surface-subtle)] border-b border-[var(--card-border)] text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                <th className="py-3 px-4">Game / Service</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Packages</th>
                <th className="py-3 px-4">Visibility</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredProducts.map((prod) => {
                const enabled = prod.isActive !== false;
                const activeCount = prod.packages.filter(
                  (p) => p.isActive !== false
                ).length;
                return (
                  <tr key={prod.id} className="hover:bg-[var(--surface-subtle)]/70">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        {prod.imageUrl ? (
                          <img
                            src={prod.imageUrl}
                            alt=""
                            className="w-10 h-10 rounded-lg object-cover bg-slate-100 shrink-0"
                          />
                        ) : (
                          <div
                            className="w-10 h-10 rounded-lg shrink-0"
                            style={{
                              background: `linear-gradient(135deg, ${prod.accentFrom}, ${prod.accentTo})`,
                            }}
                          />
                        )}
                        <div className="min-w-0">
                          <p className="font-semibold text-sm text-slate-900 truncate">
                            {prod.title}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate max-w-[240px]">
                            {prod.subtitle}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                      {prod.categoryLabel}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onManagePackages?.(prod.id)}
                        aria-label={`Manage packages for ${prod.title}`}
                        title={`Open Package Management for ${prod.title}`}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[var(--primary-light)] hover:brightness-95 text-[var(--primary-text)] font-semibold rounded-md cursor-pointer transition-colors"
                      >
                        <Package className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {activeCount}/{prod.packages.length} Packs
                        </span>
                      </button>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <button
                        type="button"
                        disabled={savingId === prod.id}
                        onClick={() => void handleToggleGameActive(prod)}
                        aria-label={`${enabled ? 'Set Inactive' : 'Set Active'} ${prod.title}`}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border cursor-pointer transition-colors ${
                          enabled
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                            : 'bg-slate-100 text-slate-600 border-[var(--card-border)] hover:bg-slate-200'
                        }`}
                      >
                        {enabled ? (
                          <>
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Active</span>
                          </>
                        ) : (
                          <>
                            <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Inactive</span>
                          </>
                        )}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditGameModal(prod)}
                          aria-label={`Edit ${prod.title}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[var(--card-bg)] border border-[var(--card-border)] hover:border-[var(--primary-border-soft)] text-slate-700 rounded-lg font-semibold cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        {confirmDeleteId === prod.id ? (
                          <span className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={savingId === prod.id}
                              onClick={() => void handleDeleteGame(prod.id)}
                              className="px-2.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-semibold cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1.5 bg-slate-100 text-slate-700 rounded-lg font-semibold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(prod.id)}
                            aria-label={`Delete ${prod.title}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[var(--card-bg)] border border-[var(--card-border)] hover:border-rose-300 text-rose-600 rounded-lg font-semibold cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Game Modal */}
      {gameModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="game-modal-title"
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
        >
          <div className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-modal rounded-2xl max-w-lg w-full p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <h2
                id="game-modal-title"
                className="font-display text-lg font-bold text-slate-900"
              >
                {editingGameId ? 'Edit Game / Service' : 'Add New Game / Service'}
              </h2>
              <button
                type="button"
                onClick={() => setGameModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveGame} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="game-title-input"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Game Name
                </label>
                <input
                  id="game-title-input"
                  type="text"
                  value={gameForm.title}
                  onChange={(e) =>
                    setGameForm((prev) => ({ ...prev, title: e.target.value }))
                  }
                  placeholder="e.g. Valorant Points (BD)"
                  className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="game-category-select"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Category
                  </label>
                  <select
                    id="game-category-select"
                    value={gameForm.category}
                    onChange={(e) => {
                      const catSlug = e.target.value;
                      const found = categoryOptions.find(
                        (c) => c.slug === catSlug || c.id === catSlug
                      );
                      setGameForm((prev) => ({
                        ...prev,
                        category: catSlug,
                        categoryLabel: found?.name ?? prev.categoryLabel,
                      }));
                    }}
                    className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  >
                    {categoryOptions.map((c) => (
                      <option key={c.id} value={c.slug}>
                        {c.name}
                        {c.isActive === false ? ' (Hidden)' : ''}
                      </option>
                    ))}
                    {gameForm.category &&
                      !categoryOptions.some(
                        (c) =>
                          c.slug === gameForm.category ||
                          c.id === gameForm.category
                      ) && (
                        <option value={gameForm.category}>
                          {gameForm.categoryLabel || gameForm.category}
                        </option>
                      )}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="game-input-kind"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Account Field Type
                  </label>
                  <select
                    id="game-input-kind"
                    value={gameForm.inputKind}
                    onChange={(e) =>
                      setGameForm((prev) => ({
                        ...prev,
                        inputKind: e.target.value as InputKind,
                      }))
                    }
                    className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  >
                    <option value="uid">Player UID</option>
                    <option value="uid_zone">Player UID + Zone ID</option>
                    <option value="phone">Phone Number</option>
                    <option value="email">Email Address</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="game-image-input"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Game Icon URL or Upload (Optional)
                  </label>
                  <span className="text-[11px] font-mono-tabular text-slate-500">
                    Auto-resized 256×256 via Cloudinary
                  </span>
                </div>

                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
                  <div
                    className="w-11 h-11 rounded-lg border border-[var(--card-border)] bg-[var(--surface-subtle)] flex items-center justify-center overflow-hidden shrink-0"
                    title="Game icon preview"
                  >
                    {gameForm.imageUrl.trim() ? (
                      <img
                        src={gameForm.imageUrl.trim()}
                        alt="Game icon preview"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ImageIcon className="w-5 h-5 text-slate-300" aria-hidden="true" />
                    )}
                  </div>

                  <input
                    id="game-image-input"
                    type="text"
                    value={gameForm.imageUrl}
                    onChange={(e) =>
                      setGameForm((prev) => ({ ...prev, imageUrl: e.target.value }))
                    }
                    placeholder="https://... or upload image →"
                    className="flex-1 min-w-[160px] px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />

                  <label
                    htmlFor="game-image-file-input"
                    onDragOver={(e) => {
                      e.preventDefault();
                      setGameIconDragOver(true);
                    }}
                    onDragLeave={() => setGameIconDragOver(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setGameIconDragOver(false);
                      const file = e.dataTransfer.files?.[0];
                      if (file) void handleGameIconFileSelect(file);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                      gameIconDragOver
                        ? 'border-[var(--primary-color)] bg-[var(--primary-light)] text-[var(--primary-text)]'
                        : 'border-slate-300 bg-[var(--surface-subtle)] hover:border-[var(--primary-color)] text-slate-700'
                    } ${gameIconUploading ? 'opacity-70 pointer-events-none' : ''}`}
                  >
                    <input
                      ref={gameIconFileRef}
                      id="game-image-file-input"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={gameIconUploading}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleGameIconFileSelect(file);
                      }}
                      className="sr-only"
                    />
                    <UploadCloud
                      className={`w-4 h-4 text-[var(--primary-color)] ${gameIconUploading ? 'animate-pulse' : ''}`}
                      aria-hidden="true"
                    />
                    <span>{gameIconUploading ? 'Uploading...' : 'Upload'}</span>
                  </label>
                </div>

                {gameIconUploading && (
                  <p className="text-[11px] font-medium text-[var(--primary-text)]">
                    Uploading game icon to Cloudinary (auto-cropping 256×256)...
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="game-input-label"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    ID Input Label
                  </label>
                  <input
                    id="game-input-label"
                    type="text"
                    value={gameForm.inputLabel}
                    onChange={(e) =>
                      setGameForm((prev) => ({
                        ...prev,
                        inputLabel: e.target.value,
                      }))
                    }
                    className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="game-speed-input"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Delivery Speed
                  </label>
                  <input
                    id="game-speed-input"
                    type="text"
                    value={gameForm.deliverySpeed}
                    onChange={(e) =>
                      setGameForm((prev) => ({
                        ...prev,
                        deliverySpeed: e.target.value,
                      }))
                    }
                    className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                </div>
              </div>

              {/* Custom Input Fields Builder */}
              <div className="bg-[var(--surface-subtle)] border border-[var(--card-border)] rounded-xl p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                    Custom Checkout Input Fields
                  </h3>
                  <span className="text-[11px] font-mono-tabular text-slate-500">
                    {gameForm.inputFields.length} configured
                  </span>
                </div>

                {gameForm.inputFields.length > 0 && (
                  <div className="space-y-2">
                    {gameForm.inputFields.map((field) => (
                      <div
                        key={field.id}
                        className="flex items-center justify-between gap-2 bg-[var(--card-bg)] border border-[var(--card-border)] rounded-lg p-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate">
                            {field.label}{' '}
                            {field.required && <span className="text-rose-600">*</span>}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            Type: <span className="font-mono text-[var(--primary-text)]">{field.type}</span>
                            {field.optionsString ? ` · Options: ${field.optionsString}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveCustomField(field.id)}
                          className="text-rose-600 hover:text-rose-800 font-semibold cursor-pointer shrink-0 px-2 py-1"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-[var(--card-border)]">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Field Label
                    </label>
                    <input
                      type="text"
                      value={tempFieldLabel}
                      onChange={(e) => setTempFieldLabel(e.target.value)}
                      placeholder="e.g. Account Email"
                      className="w-full px-3 py-1.5 text-xs bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Field Type
                    </label>
                    <select
                      value={tempFieldType}
                      onChange={(e) => setTempFieldType(e.target.value as CustomFieldType)}
                      className="w-full px-3 py-1.5 text-xs bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                    >
                      <option value="text">Text</option>
                      <option value="number">Number</option>
                      <option value="password">Password (Masked)</option>
                      <option value="radio">Radio Options</option>
                    </select>
                  </div>
                  {tempFieldType === 'radio' && (
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Radio Options (comma-separated)
                      </label>
                      <input
                        type="text"
                        value={tempFieldOptions}
                        onChange={(e) => setTempFieldOptions(e.target.value)}
                        placeholder="Facebook, EA Account, Google"
                        className="w-full px-3 py-1.5 text-xs bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                      />
                    </div>
                  )}
                  <div className="flex items-center justify-between sm:col-span-2 pt-1">
                    <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tempFieldRequired}
                        onChange={(e) => setTempFieldRequired(e.target.checked)}
                        className="rounded border-slate-300 text-[var(--primary-text)]"
                      />
                      <span>Required Field</span>
                    </label>
                    <button
                      type="button"
                      onClick={handleAddCustomField}
                      disabled={!tempFieldLabel.trim()}
                      className="px-3.5 py-1.5 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] disabled:opacity-50 text-white text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      + Add Field
                    </button>
                  </div>
                </div>
              </div>

              {/* Account Options (Product Option Selector) */}
              <div className="bg-[var(--surface-subtle)] border border-[var(--card-border)] rounded-xl p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id="enable-account-options"
                      checked={gameForm.accountOptions.enabled}
                      onChange={(e) =>
                        setGameForm((prev) => ({
                          ...prev,
                          accountOptions: {
                            ...prev.accountOptions,
                            enabled: e.target.checked,
                          },
                        }))
                      }
                      className="rounded border-slate-300 text-[var(--primary-text)]"
                    />
                    <label
                      htmlFor="enable-account-options"
                      className="text-xs font-bold text-slate-800 uppercase tracking-wider cursor-pointer"
                    >
                      Conditional Account Options (Dropdown / Selector)
                    </label>
                  </div>
                  <span className="text-[11px] font-mono-tabular text-slate-500">
                    {gameForm.accountOptions.choices.length} options
                  </span>
                </div>

                {gameForm.accountOptions.enabled && (
                  <div className="space-y-3 pt-2 border-t border-[var(--card-border)]">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Group Label (e.g. "Select Account Type")
                      </label>
                      <input
                        type="text"
                        value={gameForm.accountOptions.groupLabel}
                        onChange={(e) =>
                          setGameForm((prev) => ({
                            ...prev,
                            accountOptions: {
                              ...prev.accountOptions,
                              groupLabel: e.target.value,
                            },
                          }))
                        }
                        placeholder="Select Account Type"
                        className="w-full px-3 py-1.5 text-xs bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                      />
                    </div>

                    {/* Choices List */}
                    <div className="space-y-2">
                      {gameForm.accountOptions.choices.map((choice) => {
                        const isExpanded = activeChoiceId === choice.id;
                        return (
                          <div
                            key={choice.id}
                            className="bg-[var(--card-bg)] border border-[var(--card-border)] rounded-lg p-3 space-y-2 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-[var(--primary-dark)]">{choice.label}</span>
                                <span className="text-[10px] bg-[var(--primary-light)] text-[var(--primary-text)] px-2 py-0.5 rounded-full font-mono">
                                  {choice.fields.length} sub-fields
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setActiveChoiceId(isExpanded ? null : choice.id)}
                                  className="text-xs font-semibold text-[var(--primary-text)] hover:text-[var(--primary-dark)] px-2 py-1 bg-[var(--primary-light)] rounded cursor-pointer"
                                >
                                  {isExpanded ? 'Hide Fields' : 'Manage Fields'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveAccountChoice(choice.id)}
                                  className="text-rose-600 hover:text-rose-800 font-semibold cursor-pointer px-2 py-1"
                                >
                                  Delete
                                </button>
                              </div>
                            </div>

                            {/* Sub-fields Manager for this Choice */}
                            {isExpanded && (
                              <div className="pt-2 mt-2 border-t border-slate-100 space-y-2 pl-2 border-l-2 border-[var(--primary-border-soft)]">
                                {choice.fields.length > 0 && (
                                  <div className="space-y-1.5">
                                    {choice.fields.map((sf) => (
                                      <div
                                        key={sf.id}
                                        className="flex items-center justify-between gap-2 bg-[var(--surface-subtle)] border border-[var(--card-border)] rounded px-2.5 py-1.5 text-xs"
                                      >
                                        <div>
                                          <span className="font-semibold text-slate-800">
                                            {sf.label} {sf.required && <span className="text-rose-600">*</span>}
                                          </span>
                                          <span className="ml-2 text-[10px] text-slate-500 font-mono">
                                            [{sf.type}]
                                          </span>
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() => handleRemoveSubField(choice.id, sf.id)}
                                          className="text-rose-600 hover:text-rose-800 text-[11px] font-semibold cursor-pointer"
                                        >
                                          Remove
                                        </button>
                                      </div>
                                    ))}
                                  </div>
                                )}

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                                  <div>
                                    <input
                                      type="text"
                                      value={newSubLabel}
                                      onChange={(e) => setNewSubLabel(e.target.value)}
                                      placeholder="Field label (e.g. Email)"
                                      className="w-full px-2.5 py-1 text-xs bg-[var(--card-bg)] border border-slate-300 rounded"
                                    />
                                  </div>
                                  <div>
                                    <select
                                      value={newSubType}
                                      onChange={(e) => setNewSubType(e.target.value as CustomFieldType)}
                                      className="w-full px-2.5 py-1 text-xs bg-[var(--card-bg)] border border-slate-300 rounded"
                                    >
                                      <option value="text">Text</option>
                                      <option value="number">Number</option>
                                      <option value="password">Password</option>
                                      <option value="radio">Radio</option>
                                    </select>
                                  </div>
                                  <div className="flex items-center justify-between gap-2">
                                    <label className="inline-flex items-center gap-1 text-[11px] text-slate-700 cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={newSubRequired}
                                        onChange={(e) => setNewSubRequired(e.target.checked)}
                                        className="rounded border-slate-300 text-[var(--primary-text)]"
                                      />
                                      <span>Req</span>
                                    </label>
                                    <button
                                      type="button"
                                      onClick={() => handleAddSubField(choice.id)}
                                      disabled={!newSubLabel.trim()}
                                      className="px-2.5 py-1 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] disabled:opacity-50 text-white text-[11px] font-semibold rounded cursor-pointer"
                                    >
                                      + Field
                                    </button>
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Add New Choice */}
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={newChoiceLabel}
                        onChange={(e) => setNewChoiceLabel(e.target.value)}
                        placeholder="Add choice (e.g. Facebook, Activision)"
                        className="flex-1 px-3 py-1.5 text-xs bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                      />
                      <button
                        type="button"
                        onClick={handleAddAccountChoice}
                        disabled={!newChoiceLabel.trim()}
                        className="px-3.5 py-1.5 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] disabled:opacity-50 text-white text-xs font-semibold rounded-lg cursor-pointer shrink-0"
                      >
                        + Add Choice
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="game-subtitle-input"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Short Subtitle
                </label>
                <input
                  id="game-subtitle-input"
                  type="text"
                  value={gameForm.subtitle}
                  onChange={(e) =>
                    setGameForm((prev) => ({ ...prev, subtitle: e.target.value }))
                  }
                  className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="game-description-override-input"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Per-Game Description Override (Optional)
                  </label>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setGameForm((prev) => ({
                          ...prev,
                          description: `${prev.description}<b>গুরুত্বপূর্ণ</b>`,
                        }))
                      }
                      className="px-2 py-0.5 text-[10px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded cursor-pointer"
                    >
                      + Bold
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setGameForm((prev) => ({
                          ...prev,
                          description: `${prev.description}\n<ul>\n<li>নিয়ম ১</li>\n</ul>`,
                        }))
                      }
                      className="px-2 py-0.5 text-[10px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded cursor-pointer"
                    >
                      + List
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setGameForm((prev) => ({
                          ...prev,
                          description: `${prev.description}<a href="https://">Link</a>`,
                        }))
                      }
                      className="px-2 py-0.5 text-[10px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded cursor-pointer"
                    >
                      + Link
                    </button>
                  </div>
                </div>
                <textarea
                  id="game-description-override-input"
                  rows={4}
                  value={gameForm.description}
                  onChange={(e) =>
                    setGameForm((prev) => ({
                      ...prev,
                      description: e.target.value,
                    }))
                  }
                  maxLength={15000}
                  placeholder="Leave empty to use the Global Game Description from Site Settings..."
                  className="w-full px-3.5 py-2 text-xs font-mono bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Saved to <code className="font-mono-tabular">games/{gameForm.id || '{gameId}'}/description</code>. Leave blank to inherit the global description.
                </p>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={gameForm.isActive}
                  onChange={(e) =>
                    setGameForm((prev) => ({
                      ...prev,
                      isActive: e.target.checked,
                    }))
                  }
                  className="rounded border-slate-300 text-[var(--primary-text)]"
                />
                <span>Active (Show on Storefront)</span>
              </label>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setGameModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingId !== null || gameIconUploading}
                  className="px-5 py-2 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] disabled:opacity-60 text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  {savingId ? 'Saving...' : editingGameId ? 'Save Changes' : 'Create Game'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
