import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Edit3,
  Eye,
  EyeOff,
  Lock,
  Plus,
  RotateCcw,
  Tags,
  Trash2,
  X,
} from 'lucide-react';
import { ALL_SERVICES_CATEGORY, DEFAULT_CATEGORIES } from '../../data/catalog';
import type { StoreCategory, TopupProduct } from '../../types/store';
import {
  slugifyCategoryName,
  validateCategoryInput,
} from '../../utils/adminLogic';
import { doesProductMatchCategory } from '../../utils/orderLogic';

interface AdminCategoriesSectionProps {
  categories: StoreCategory[];
  products: TopupProduct[];
  isCategoriesDbBacked: boolean;
  onSaveCategories: (next: StoreCategory[]) => Promise<void>;
  onNotifyToast?: (msg: string) => void;
}

const PRESET_ICONS = ['', '🔥', '🎮', '💎', '📱', '✨', '🌐', '👑', '🎁', '⚡'];

interface CategoryFormState {
  id: string;
  name: string;
  slug: string;
  sectionTitle: string;
  icon: string;
  order: string;
  isActive: boolean;
  slugManuallyEdited: boolean;
}

export function AdminCategoriesSection({
  categories,
  products,
  isCategoriesDbBacked,
  onSaveCategories,
  onNotifyToast,
}: AdminCategoriesSectionProps) {
  const sortedCategories = useMemo(
    () =>
      [...categories].sort((a, b) => {
        if (a.order !== b.order) return a.order - b.order;
        return a.name.localeCompare(b.name);
      }),
    [categories]
  );

  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const nextDefaultOrder = useMemo(() => {
    const orders = sortedCategories
      .map((c) => Number(c.order))
      .filter((n) => Number.isFinite(n));
    if (orders.length === 0) return 0;
    return Math.max(...orders) + 1;
  }, [sortedCategories]);

  const [form, setForm] = useState<CategoryFormState>({
    id: '',
    name: '',
    slug: '',
    sectionTitle: '',
    icon: '',
    order: String(nextDefaultOrder),
    isActive: true,
    slugManuallyEdited: false,
  });

  const openAddForm = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setEditingId(null);
    setForm({
      id: '',
      name: '',
      slug: '',
      sectionTitle: '',
      icon: '',
      order: String(nextDefaultOrder),
      isActive: true,
      slugManuallyEdited: false,
    });
    setShowForm(true);
  };

  const openEditForm = (cat: StoreCategory) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setEditingId(cat.id);
    setForm({
      id: cat.id,
      name: cat.name,
      slug: cat.slug,
      sectionTitle: cat.sectionTitle ?? cat.name,
      icon: cat.icon ?? '',
      order: String(cat.order),
      isActive: cat.isActive !== false,
      slugManuallyEdited: true,
    });
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setErrorMsg(null);
  };

  const handleNameChange = (value: string) => {
    setForm((prev) => {
      const nextSlug = prev.slugManuallyEdited
        ? prev.slug
        : slugifyCategoryName(value);
      return {
        ...prev,
        name: value,
        slug: nextSlug,
      };
    });
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const parsedOrder = Number(form.order.trim() === '' ? '0' : form.order);
    const cleanName = form.name.trim();
    const resolvedSlug =
      form.slug.trim() || slugifyCategoryName(cleanName);

    const check = validateCategoryInput(
      {
        name: cleanName,
        slug: resolvedSlug,
        order: parsedOrder,
        icon: form.icon,
      },
      sortedCategories,
      editingId
    );
    if (!check.valid) {
      setErrorMsg(check.error ?? 'Invalid category fields.');
      return;
    }

    const cleanSlug = resolvedSlug
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '');

    const categoryRecord: StoreCategory = {
      id: editingId ?? cleanSlug,
      name: cleanName,
      slug: cleanSlug,
      sectionTitle: form.sectionTitle.trim() || cleanName,
      icon: form.icon.trim() || undefined,
      order: Math.round(parsedOrder),
      isActive: form.isActive,
    };

    const nextCategories = editingId
      ? sortedCategories.map((c) => (c.id === editingId ? categoryRecord : c))
      : [...sortedCategories, categoryRecord];

    setSaving(true);
    try {
      await onSaveCategories(nextCategories);
      const msg = editingId
        ? `Updated category "${categoryRecord.name}".`
        : `Added category "${categoryRecord.name}".`;
      setSuccessMsg(msg);
      onNotifyToast?.(msg);
      setShowForm(false);
      setEditingId(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to save category.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (cat: StoreCategory) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    const nextState = cat.isActive === false;
    const nextList = sortedCategories.map((c) =>
      c.id === cat.id ? { ...c, isActive: nextState } : c
    );
    setSaving(true);
    try {
      await onSaveCategories(nextList);
      const msg = nextState
        ? `"${cat.name}" is now visible on Homepage.`
        : `"${cat.name}" hidden from Homepage.`;
      setSuccessMsg(msg);
      onNotifyToast?.(msg);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to toggle category status.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleMoveOrder = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= sortedCategories.length) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const reordered = [...sortedCategories];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    const normalized = reordered.map((cat, idx) => ({
      ...cat,
      order: idx,
    }));

    setSaving(true);
    try {
      await onSaveCategories(normalized);
      onNotifyToast?.('Category display order updated.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to reorder categories.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCategory = async (cat: StoreCategory) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    const nextList = sortedCategories.filter((c) => c.id !== cat.id);
    setSaving(true);
    try {
      await onSaveCategories(nextList);
      setConfirmDeleteId(null);
      if (editingId === cat.id) {
        setShowForm(false);
        setEditingId(null);
      }
      const msg =
        nextList.length === 0
          ? `Deleted "${cat.name}". Storefront fell back to default categories.`
          : `Deleted category "${cat.name}".`;
      setSuccessMsg(msg);
      onNotifyToast?.(msg);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to delete category.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setSaving(true);
    try {
      await onSaveCategories(DEFAULT_CATEGORIES);
      setConfirmReset(false);
      setShowForm(false);
      setEditingId(null);
      const msg = 'Restored default storefront categories.';
      setSuccessMsg(msg);
      onNotifyToast?.(msg);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to reset categories.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-label="Category Management" className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Category Management
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Manage Homepage filter tabs and Game Management categories in real time ({isCategoriesDbBacked ? 'synced live' : 'using defaults until saved'}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-[var(--card-bg)] hover:bg-[var(--surface-subtle)] border border-slate-300 text-slate-700 text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset Defaults</span>
            </button>
          ) : (
            <div className="inline-flex items-center gap-1.5 bg-amber-50 border border-amber-200 px-2.5 py-1.5 rounded-xl">
              <span className="text-xs font-semibold text-amber-900">
                Restore 6 defaults?
              </span>
              <button
                type="button"
                onClick={() => void handleResetDefaults()}
                disabled={saving}
                className="px-2 py-1 bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold rounded-lg cursor-pointer"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2 py-1 bg-[var(--card-bg)] border border-slate-300 text-slate-700 text-[11px] font-semibold rounded-lg cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={openAddForm}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-white text-xs font-semibold rounded-xl cursor-pointer shadow-xs disabled:opacity-50"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add Category</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs sm:text-sm font-medium text-rose-800 flex items-center justify-between gap-3"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            aria-label="Dismiss error"
            className="text-rose-500 hover:text-rose-800 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm font-medium text-emerald-800 flex items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
            {successMsg}
          </span>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            aria-label="Dismiss notice"
            className="text-emerald-600 hover:text-emerald-900 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {showForm && (
        <form
          onSubmit={(e) => void handleSaveForm(e)}
          className="bg-[var(--card-bg)] border border-[var(--primary-border-soft)] glass-card rounded-2xl p-5 sm:p-6 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Tags className="w-4 h-4 text-[var(--primary-text)]" aria-hidden="true" />
              <h2 className="font-display text-base font-bold text-slate-900">
                {editingId ? 'Edit Category' : 'Add New Category'}
              </h2>
            </div>
            <button
              type="button"
              onClick={closeForm}
              aria-label="Close category form"
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label
                htmlFor="category-name-input"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Category Name
              </label>
              <input
                id="category-name-input"
                type="text"
                required
                maxLength={60}
                value={form.name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="e.g. Steam Cards"
                className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
            </div>

            <div>
              <label
                htmlFor="category-slug-input"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Slug / ID (auto or manual)
              </label>
              <input
                id="category-slug-input"
                type="text"
                required
                maxLength={64}
                value={form.slug}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    slug: e.target.value.toLowerCase(),
                    slugManuallyEdited: true,
                  }))
                }
                placeholder="e.g. steam-cards"
                className="w-full px-3.5 py-2 text-sm font-mono-tabular bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
            </div>

            <div>
              <label
                htmlFor="category-order-input"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Display Order
              </label>
              <input
                id="category-order-input"
                type="number"
                min={0}
                max={9999}
                value={form.order}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, order: e.target.value }))
                }
                className="w-full px-3.5 py-2 text-sm font-mono-tabular bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
            </div>

            <div>
              <label
                htmlFor="category-section-title-input"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Section Heading (Optional)
              </label>
              <input
                id="category-section-title-input"
                type="text"
                maxLength={80}
                value={form.sectionTitle}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, sectionTitle: e.target.value }))
                }
                placeholder="Defaults to Category Name"
                className="w-full px-3.5 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
            <div className="space-y-2">
              <label
                htmlFor="category-icon-input"
                className="block text-xs font-semibold text-slate-700"
              >
                Icon / Emoji (Optional)
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                {PRESET_ICONS.map((preset) => {
                  const isSelected = form.icon === preset;
                  return (
                    <button
                      key={preset || 'none'}
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({ ...prev, icon: preset }))
                      }
                      className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[var(--primary-color)] text-white border-[var(--primary-color)]'
                          : 'bg-[var(--surface-subtle)] text-slate-700 border-[var(--card-border)] hover:bg-slate-100'
                      }`}
                    >
                      {preset || 'None'}
                    </button>
                  );
                })}
                <input
                  id="category-icon-input"
                  type="text"
                  maxLength={24}
                  value={form.icon}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, icon: e.target.value }))
                  }
                  placeholder="Custom emoji"
                  className="w-28 px-2.5 py-1.5 text-xs bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                />
              </div>
            </div>

            <div className="flex items-center justify-between md:justify-end gap-4 pt-2 md:pt-5">
              <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, isActive: e.target.checked }))
                  }
                  className="w-4 h-4 rounded border-slate-300 text-[var(--primary-text)] focus:ring-[var(--primary-color)]"
                />
                <span className="text-xs font-semibold text-slate-700">
                  Active (visible on storefront)
                </span>
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={closeForm}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-[var(--card-bg)] border border-slate-300 rounded-lg hover:bg-[var(--surface-subtle)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] rounded-lg cursor-pointer disabled:opacity-60"
                >
                  {saving
                    ? 'Saving...'
                    : editingId
                      ? 'Save Changes'
                      : 'Create Category'}
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      <div className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-2xl overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 bg-[var(--surface-subtle)] border-b border-[var(--card-border)] flex items-center justify-between gap-4">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Storefront Categories ({sortedCategories.length})
          </p>
          <p className="text-[11px] text-slate-500">
            Synced live to storefront category tabs
          </p>
        </div>

        {/* Fixed Static 'All Services' Row */}
        <div className="px-5 py-3.5 bg-[var(--primary-light)]/60 border-b border-[var(--card-border)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-[var(--primary-color)] text-white shrink-0">
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="text-sm font-bold text-slate-900">
                  {ALL_SERVICES_CATEGORY.name}
                </p>
                <span className="text-[11px] font-mono-tabular px-1.5 py-0.5 rounded bg-[var(--primary-light)] text-[var(--primary-text)]">
                  slug: all
                </span>
              </div>
              <p className="text-xs text-slate-600">
                Always pinned first on the Homepage filter bar (cannot be deleted).
              </p>
            </div>
          </div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--primary-text)]">
            Always Active
          </span>
        </div>

        {/* Dynamic Categories List */}
        <div className="divide-y divide-slate-200">
          {sortedCategories.map((cat, idx) => {
            const gameCount = products.filter((p) =>
              doesProductMatchCategory(p, cat.slug, sortedCategories)
            ).length;
            const active = cat.isActive !== false;
            const isDeleting = confirmDeleteId === cat.id;

            return (
              <div
                key={cat.id}
                className={`px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                  active ? 'bg-[var(--card-bg)] hover:bg-[var(--surface-subtle)]/70' : 'bg-[var(--surface-subtle)]/80 opacity-80'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex flex-col items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleMoveOrder(idx, -1)}
                      disabled={saving || idx === 0}
                      aria-label={`Move ${cat.name} up`}
                      className="p-0.5 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <span className="font-mono-tabular text-[11px] font-bold text-slate-600">
                      #{cat.order}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleMoveOrder(idx, 1)}
                      disabled={saving || idx === sortedCategories.length - 1}
                      aria-label={`Move ${cat.name} down`}
                      className="p-0.5 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {cat.icon && (
                        <span className="text-sm" aria-hidden="true">
                          {cat.icon}
                        </span>
                      )}
                      <p className="text-sm font-bold text-slate-900 truncate">
                        {cat.name}
                      </p>
                      <span className="text-[11px] font-mono-tabular px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                        {cat.slug}
                      </span>
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                          active
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-slate-200 text-slate-600 border border-slate-300'
                        }`}
                      >
                        {active ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Section: {cat.sectionTitle || cat.name} · {gameCount}{' '}
                      {gameCount === 1 ? 'game' : 'games'} assigned
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleToggleActive(cat)}
                    disabled={saving}
                    title={active ? 'Hide from Homepage' : 'Show on Homepage'}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer disabled:opacity-50 ${
                      active
                        ? 'bg-[var(--card-bg)] border-slate-300 text-slate-700 hover:bg-slate-100'
                        : 'bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-700'
                    }`}
                  >
                    {active ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Hide</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Activate</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditForm(cat)}
                    disabled={saving}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-[var(--card-bg)] border border-slate-300 text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Edit</span>
                  </button>

                  {!isDeleting ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(cat.id)}
                      disabled={saving}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-[var(--card-bg)] border border-rose-200 text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  ) : (
                    <div className="inline-flex items-center gap-1 bg-rose-50 border border-rose-200 px-2 py-1 rounded-lg">
                      <button
                        type="button"
                        onClick={() => void handleDeleteCategory(cat)}
                        disabled={saving}
                        className="px-2 py-0.5 bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold rounded cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-0.5 bg-[var(--card-bg)] border border-slate-300 text-slate-700 text-[11px] font-semibold rounded cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
