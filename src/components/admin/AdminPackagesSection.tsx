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
import { uploadPackageIconToCloudinary } from '../../services/cloudinaryService';
import type { TopupPackage, TopupProduct } from '../../types/store';
import { validateAdminPackageInput } from '../../utils/adminLogic';
import { validateBannerImageFile } from '../../utils/bannerImage';
import { formatBdt } from '../../utils/orderLogic';

interface AdminPackagesSectionProps {
  products: TopupProduct[];
  selectedGameId: string;
  onSelectGameId: (gameId: string) => void;
  isCloudBacked: boolean;
  onSaveGamePackages: (
    productId: string,
    packages: TopupPackage[]
  ) => Promise<void>;
  onNotifyToast?: (message: string) => void;
}

interface PackageModalFormState {
  gameId: string;
  label: string;
  priceBdt: string;
  unitAmount: string;
  order: string;
  imageUrl: string;
  isActive: boolean;
  inStock: boolean;
  popular: boolean;
}

export function AdminPackagesSection({
  products,
  selectedGameId,
  onSelectGameId,
  isCloudBacked,
  onSaveGamePackages,
  onNotifyToast,
}: AdminPackagesSectionProps) {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [confirmDeletePkgId, setConfirmDeletePkgId] = useState<string | null>(
    null
  );

  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [editingPkgId, setEditingPkgId] = useState<string | null>(null);
  const [editingOriginalGameId, setEditingOriginalGameId] = useState<
    string | null
  >(null);
  const [form, setForm] = useState<PackageModalFormState>({
    gameId: selectedGameId || products[0]?.id || '',
    label: '',
    priceBdt: '',
    unitAmount: '',
    order: '0',
    imageUrl: '',
    isActive: true,
    inStock: true,
    popular: false,
  });

  const [iconUploading, setIconUploading] = useState<boolean>(false);
  const [iconDragOver, setIconDragOver] = useState<boolean>(false);
  const iconFileRef = useRef<HTMLInputElement | null>(null);

  const activeGame = useMemo(() => {
    if (products.length === 0) return null;
    return (
      products.find((p) => p.id === selectedGameId) ?? products[0] ?? null
    );
  }, [products, selectedGameId]);

  const activeGameId = activeGame?.id ?? '';

  const filteredPackages = useMemo(() => {
    if (!activeGame) return [];
    const sorted = [...activeGame.packages]
      .map((pkg, idx) => ({ pkg, idx }))
      .sort((a, b) => {
        const orderA =
          typeof a.pkg.order === 'number' && Number.isFinite(a.pkg.order)
            ? a.pkg.order
            : a.idx;
        const orderB =
          typeof b.pkg.order === 'number' && Number.isFinite(b.pkg.order)
            ? b.pkg.order
            : b.idx;
        return orderA - orderB;
      })
      .map(({ pkg }) => pkg);
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sorted;
    return sorted.filter(
      (pkg) =>
        pkg.label.toLowerCase().includes(q) ||
        (pkg.unitAmount ?? '').toLowerCase().includes(q) ||
        String(pkg.priceBdt).includes(q)
    );
  }, [activeGame, searchQuery]);

  const activePackagesCount = useMemo(() => {
    if (!activeGame) return 0;
    return activeGame.packages.filter((p) => p.isActive !== false).length;
  }, [activeGame]);

  const openAddModal = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setEditingPkgId(null);
    setEditingOriginalGameId(null);
    setForm({
      gameId: activeGameId || products[0]?.id || '',
      label: '',
      priceBdt: '',
      unitAmount: '',
      order: String(activeGame?.packages.length ?? 0),
      imageUrl: '',
      isActive: true,
      inStock: true,
      popular: false,
    });
    if (iconFileRef.current) iconFileRef.current.value = '';
    setModalOpen(true);
  };

  const openEditModal = (pkg: TopupPackage) => {
    if (!activeGame) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setEditingPkgId(pkg.id);
    setEditingOriginalGameId(activeGame.id);
    const idx = activeGame.packages.findIndex((p) => p.id === pkg.id);
    setForm({
      gameId: activeGame.id,
      label: pkg.label,
      priceBdt: String(pkg.priceBdt),
      unitAmount: pkg.unitAmount ?? '',
      order: String(
        typeof pkg.order === 'number' && Number.isFinite(pkg.order)
          ? pkg.order
          : Math.max(0, idx)
      ),
      imageUrl: pkg.imageUrl ?? '',
      isActive: pkg.isActive !== false,
      inStock: pkg.inStock !== false,
      popular: Boolean(pkg.popular),
    });
    if (iconFileRef.current) iconFileRef.current.value = '';
    setModalOpen(true);
  };

  const handleIconFileSelect = async (file: File) => {
    setErrorMsg(null);
    const check = validateBannerImageFile(file);
    if (!check.valid) {
      setErrorMsg(check.error ?? 'Invalid package icon image file.');
      return;
    }

    setIconUploading(true);
    try {
      const uploaded = await uploadPackageIconToCloudinary(file);
      setForm((prev) => ({
        ...prev,
        imageUrl: uploaded.imageUrl,
      }));
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to upload package icon to Cloudinary.'
      );
    } finally {
      setIconUploading(false);
      if (iconFileRef.current) iconFileRef.current.value = '';
    }
  };

  const handleSavePackage = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (iconUploading) {
      setErrorMsg('Wait for the package icon upload to finish.');
      return;
    }

    const targetGame = products.find((p) => p.id === form.gameId);
    if (!targetGame) {
      setErrorMsg('Please select a valid game.');
      return;
    }

    const priceNum = Number(form.priceBdt);
    const check = validateAdminPackageInput(
      form.label,
      priceNum,
      form.unitAmount,
      form.imageUrl
    );
    if (!check.valid) {
      setErrorMsg(check.error ?? 'Check package details.');
      return;
    }

    const parsedOrder = Number(form.order);
    const pkgPayload: TopupPackage = {
      id:
        editingPkgId ||
        `${targetGame.id}-${Date.now().toString().slice(-6)}`,
      label: form.label.trim(),
      priceBdt: Math.round(priceNum),
      unitAmount: form.unitAmount.trim() || undefined,
      imageUrl: form.imageUrl.trim() || undefined,
      order: Number.isFinite(parsedOrder)
        ? Math.max(0, Math.round(parsedOrder))
        : targetGame.packages.length,
      isActive: form.isActive,
      inStock: form.inStock,
      popular: form.popular,
    };

    setSavingKey('modal');
    try {
      const movedAcrossGames =
        Boolean(editingPkgId) &&
        Boolean(editingOriginalGameId) &&
        editingOriginalGameId !== targetGame.id;

      if (movedAcrossGames && editingOriginalGameId) {
        const sourceGame = products.find((p) => p.id === editingOriginalGameId);
        if (sourceGame) {
          const remainingSource = sourceGame.packages.filter(
            (p) => p.id !== editingPkgId
          );
          await onSaveGamePackages(sourceGame.id, remainingSource);
        }
        const nextTargetPackages = [...targetGame.packages, pkgPayload];
        await onSaveGamePackages(targetGame.id, nextTargetPackages);
      } else {
        const existsInTarget = editingPkgId
          ? targetGame.packages.some((p) => p.id === editingPkgId)
          : false;
        const nextPackages = existsInTarget
          ? targetGame.packages.map((p) =>
              p.id === editingPkgId ? pkgPayload : p
            )
          : [...targetGame.packages, pkgPayload];
        await onSaveGamePackages(targetGame.id, nextPackages);
      }

      onSelectGameId(targetGame.id);
      setModalOpen(false);
      const msg = editingPkgId
        ? `Updated package "${pkgPayload.label}" in ${targetGame.title}.`
        : `Added package "${pkgPayload.label}" to ${targetGame.title}.`;
      setSuccessMsg(msg);
      onNotifyToast?.(msg);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to save package.'
      );
    } finally {
      setSavingKey(null);
    }
  };

  const handleToggleActive = async (pkg: TopupPackage) => {
    if (!activeGame) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    const nextActive = pkg.isActive === false;
    const nextPackages = activeGame.packages.map((item) =>
      item.id === pkg.id ? { ...item, isActive: nextActive } : item
    );

    setSavingKey(`toggle-${pkg.id}`);
    try {
      await onSaveGamePackages(activeGame.id, nextPackages);
      onNotifyToast?.(
        `"${pkg.label}" is now ${nextActive ? 'Active' : 'Inactive'}.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to update package active state.'
      );
    } finally {
      setSavingKey(null);
    }
  };

  const handleDeletePackage = async (pkg: TopupPackage) => {
    if (!activeGame) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    const nextPackages = activeGame.packages.filter(
      (item) => item.id !== pkg.id
    );

    setSavingKey(`delete-${pkg.id}`);
    try {
      await onSaveGamePackages(activeGame.id, nextPackages);
      setConfirmDeletePkgId(null);
      const msg = `Deleted "${pkg.label}" from ${activeGame.title}.`;
      setSuccessMsg(msg);
      onNotifyToast?.(msg);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to delete package.'
      );
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <section aria-label="Package Management" className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Package Management
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Create, edit, toggle, or remove top-up packages synced live under
            Realtime Database{' '}
            <code className="font-mono-tabular">
              games/{activeGameId || '{gameId}'}/packages
            </code>
            . {!isCloudBacked && 'First edit automatically seeds the catalog.'}
          </p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          disabled={products.length === 0}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] disabled:opacity-50 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>+ Add Package</span>
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl p-4 shadow-xs">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
          <div className="md:col-span-6">
            <label
              htmlFor="package-game-filter"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Filter by Game
            </label>
            <select
              id="package-game-filter"
              value={activeGameId}
              onChange={(e) => {
                onSelectGameId(e.target.value);
                setConfirmDeletePkgId(null);
              }}
              disabled={products.length === 0}
              className="w-full px-3 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] text-slate-900 font-medium"
            >
              {products.length === 0 ? (
                <option value="">No games available</option>
              ) : (
                products.map((prod) => (
                  <option key={prod.id} value={prod.id}>
                    {prod.title} ({prod.packages.length} packs)
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="md:col-span-4">
            <label
              htmlFor="package-search-input"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Search Packages
            </label>
            <div className="relative">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="package-search-input"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by package name or price..."
                className="w-full pl-9 pr-8 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear package search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <div className="md:col-span-2 flex md:justify-end">
            {activeGame && (
              <div className="text-left md:text-right">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                  Active / Total
                </p>
                <p className="text-sm font-mono-tabular font-bold text-slate-900">
                  {activePackagesCount} / {activeGame.packages.length} Packs
                </p>
              </div>
            )}
          </div>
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

      {/* Packages Table */}
      <div className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl overflow-hidden shadow-xs">
        {activeGame && (
          <div className="px-4 py-3 border-b border-[var(--card-border)] bg-[var(--surface-subtle)]/70 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {activeGame.imageUrl ? (
                <img
                  src={activeGame.imageUrl}
                  alt=""
                  className="w-8 h-8 rounded-lg object-cover border border-[var(--card-border)] shrink-0"
                />
              ) : (
                <div
                  className="w-8 h-8 rounded-lg shrink-0"
                  style={{
                    background: `linear-gradient(135deg, ${activeGame.accentFrom}, ${activeGame.accentTo})`,
                  }}
                />
              )}
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 truncate">
                  {activeGame.title}
                </p>
                <p className="text-[11px] text-slate-500">
                  {activeGame.categoryLabel} · {filteredPackages.length} shown
                </p>
              </div>
            </div>
          </div>
        )}

        {!activeGame ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Create a game in Games &amp; Packs first to add packages.
          </div>
        ) : filteredPackages.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
              <Package className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">
                {searchQuery
                  ? 'No packages match your search'
                  : `No packages yet for ${activeGame.title}`}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                {searchQuery
                  ? 'Try clearing the search query or switch games above.'
                  : 'Click "+ Add Package" to add the first top-up package.'}
              </p>
            </div>
            {!searchQuery && (
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Add First Package</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[var(--surface-subtle)] border-b border-[var(--card-border)] text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                  <th className="py-3 px-4">Icon</th>
                  <th className="py-3 px-4">Package Name</th>
                  <th className="py-3 px-4 text-right">Price (BDT)</th>
                  <th className="py-3 px-4">Active</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredPackages.map((pkg) => {
                  const isActive = pkg.isActive !== false;
                  const inStock = pkg.inStock !== false;
                  const isToggling = savingKey === `toggle-${pkg.id}`;
                  const isDeleting = savingKey === `delete-${pkg.id}`;
                  return (
                    <tr key={pkg.id} className="hover:bg-[var(--surface-subtle)]/70">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="w-10 h-10 rounded-lg border border-[var(--card-border)] bg-[var(--surface-subtle)] flex items-center justify-center overflow-hidden">
                          {pkg.imageUrl ? (
                            <img
                              src={pkg.imageUrl}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Package
                              className="w-4 h-4 text-slate-400"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900">
                            {pkg.label}
                            {pkg.popular && (
                              <span className="ml-1.5 text-[11px] font-semibold text-[var(--primary-text)]">
                                (Popular)
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {[
                              pkg.unitAmount,
                              !inStock ? 'Out of Stock' : null,
                            ]
                              .filter(Boolean)
                              .join(' · ') || pkg.id}
                          </p>
                        </div>
                      </td>

                      <td className="py-3 px-4 text-right font-mono-tabular font-bold text-sm text-slate-900 whitespace-nowrap">
                        {formatBdt(pkg.priceBdt)}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={isActive}
                          aria-label={`Toggle active status for ${pkg.label}`}
                          disabled={isToggling || isDeleting}
                          onClick={() => void handleToggleActive(pkg)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-60 ${
                            isActive
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                              : 'bg-slate-100 text-slate-600 border-[var(--card-border)] hover:bg-slate-200'
                          }`}
                        >
                          {isActive ? (
                            <>
                              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{isToggling ? 'Saving...' : 'Active'}</span>
                            </>
                          ) : (
                            <>
                              <EyeOff
                                className="w-3.5 h-3.5"
                                aria-hidden="true"
                              />
                              <span>
                                {isToggling ? 'Saving...' : 'Inactive'}
                              </span>
                            </>
                          )}
                        </button>
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {confirmDeletePkgId === pkg.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => void handleDeletePackage(pkg)}
                              className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white rounded-md font-semibold cursor-pointer"
                            >
                              {isDeleting ? 'Deleting...' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => setConfirmDeletePkgId(null)}
                              className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md font-semibold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(pkg)}
                              aria-label={`Edit ${pkg.label}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 border border-[var(--card-border)] hover:bg-slate-100 text-slate-700 rounded-md font-semibold cursor-pointer"
                            >
                              <Edit3
                                className="w-3.5 h-3.5"
                                aria-hidden="true"
                              />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeletePkgId(pkg.id)}
                              aria-label={`Delete ${pkg.label}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 border border-rose-200 hover:bg-rose-50 text-rose-700 rounded-md font-semibold cursor-pointer"
                            >
                              <Trash2
                                className="w-3.5 h-3.5"
                                aria-hidden="true"
                              />
                              <span>Delete</span>
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Package Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pkg-modal-title"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
        >
          <form
            onSubmit={handleSavePackage}
            className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-2xl shadow-xl w-full max-w-lg my-auto overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[var(--card-border)] flex items-center justify-between bg-[var(--surface-subtle)]/70">
              <div>
                <h2
                  id="pkg-modal-title"
                  className="font-display text-lg font-bold text-slate-900"
                >
                  {editingPkgId ? 'Edit Package' : 'Add New Package'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Saved directly to Realtime Database{' '}
                  <code className="font-mono-tabular">
                    games/{form.gameId || '{gameId}'}/packages
                  </code>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {errorMsg && (
                <div
                  role="alert"
                  className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700"
                >
                  {errorMsg}
                </div>
              )}

              <div>
                <label
                  htmlFor="pkg-modal-game"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Select Game
                </label>
                <select
                  id="pkg-modal-game"
                  value={form.gameId}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, gameId: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] text-slate-900"
                >
                  {products.map((prod) => (
                    <option key={prod.id} value={prod.id}>
                      {prod.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                <div className="sm:col-span-7">
                  <label
                    htmlFor="pkg-modal-name"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Package Name
                  </label>
                  <input
                    id="pkg-modal-name"
                    type="text"
                    required
                    value={form.label}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, label: e.target.value }))
                    }
                    placeholder="e.g. 100 Diamonds"
                    className="w-full px-3 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                </div>

                <div className="sm:col-span-5">
                  <label
                    htmlFor="pkg-modal-price"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Price (BDT)
                  </label>
                  <input
                    id="pkg-modal-price"
                    type="number"
                    min={1}
                    required
                    value={form.priceBdt}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, priceBdt: e.target.value }))
                    }
                    placeholder="85"
                    className="w-full px-3 py-2 text-sm font-mono-tabular bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                <div className="sm:col-span-8">
                  <label
                    htmlFor="pkg-modal-unit"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Unit Amount / Subtitle (Optional)
                  </label>
                  <input
                    id="pkg-modal-unit"
                    type="text"
                    value={form.unitAmount}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, unitAmount: e.target.value }))
                    }
                    placeholder="e.g. 100 + 10 Bonus Diamonds"
                    className="w-full px-3 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                </div>

                <div className="sm:col-span-4">
                  <label
                    htmlFor="pkg-modal-order"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Sort Order
                  </label>
                  <input
                    id="pkg-modal-order"
                    type="number"
                    min={0}
                    value={form.order}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, order: e.target.value }))
                    }
                    placeholder="0"
                    className="w-full px-3 py-2 text-sm font-mono-tabular bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                </div>
              </div>

              {/* Icon Upload (Cloudinary) + URL Preview */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="pkg-modal-icon-url"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Package Icon (Cloudinary Upload or URL)
                  </label>
                  <span className="text-[11px] font-mono-tabular text-slate-500">
                    Auto-resized 64×64
                  </span>
                </div>

                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
                  <div
                    className="w-10 h-10 rounded-lg border border-[var(--card-border)] bg-[var(--surface-subtle)] flex items-center justify-center overflow-hidden shrink-0"
                    title="Package icon preview"
                  >
                    {form.imageUrl.trim() ? (
                      <img
                        src={form.imageUrl.trim()}
                        alt="Package icon preview"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ImageIcon
                        className="w-4 h-4 text-slate-400"
                        aria-hidden="true"
                      />
                    )}
                  </div>

                  <input
                    id="pkg-modal-icon-url"
                    type="text"
                    value={form.imageUrl}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, imageUrl: e.target.value }))
                    }
                    placeholder="https://... or upload file →"
                    className="flex-1 min-w-[150px] px-3 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />

                  <label
                    htmlFor="pkg-modal-icon-file"
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIconDragOver(true);
                    }}
                    onDragLeave={() => setIconDragOver(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIconDragOver(false);
                      const file = e.dataTransfer.files?.[0];
                      if (file) void handleIconFileSelect(file);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      iconDragOver
                        ? 'border-[var(--primary-color)] bg-[var(--primary-light)] text-[var(--primary-text)]'
                        : 'border-slate-300 bg-[var(--card-bg)] hover:border-[var(--primary-color)] text-slate-700'
                    } ${iconUploading ? 'opacity-70 pointer-events-none' : ''}`}
                  >
                    <input
                      ref={iconFileRef}
                      id="pkg-modal-icon-file"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={iconUploading}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleIconFileSelect(file);
                      }}
                      className="sr-only"
                    />
                    <UploadCloud
                      className={`w-4 h-4 text-[var(--primary-color)] ${iconUploading ? 'animate-pulse' : ''}`}
                      aria-hidden="true"
                    />
                    <span>{iconUploading ? 'Uploading...' : 'Upload'}</span>
                  </label>
                </div>
              </div>

              {/* Active Toggle & Options */}
              <div className="bg-[var(--surface-subtle)] border border-[var(--card-border)] rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={form.isActive}
                    aria-label="Package Active Toggle"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        isActive: !prev.isActive,
                      }))
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] focus:ring-offset-1 ${
                      form.isActive ? 'bg-emerald-600' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-[var(--card-bg)] shadow-xs transition-transform ${
                        form.isActive ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                  <div>
                    <p className="text-xs font-semibold text-slate-900">
                      Active on Storefront
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {form.isActive
                        ? 'Visible and selectable by customers'
                        : 'Hidden from storefront product grid'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.inStock}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          inStock: e.target.checked,
                        }))
                      }
                      className="rounded border-slate-300 text-[var(--primary-text)]"
                    />
                    <span>In Stock</span>
                  </label>

                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.popular}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          popular: e.target.checked,
                        }))
                      }
                      className="rounded border-slate-300 text-[var(--primary-text)]"
                    />
                    <span>Popular</span>
                  </label>
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-[var(--surface-subtle)] border-t border-[var(--card-border)] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-[var(--card-bg)] border border-slate-300 hover:bg-[var(--surface-subtle)] rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingKey === 'modal' || iconUploading}
                className="px-4 py-2 text-xs font-semibold text-white bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] disabled:opacity-60 rounded-lg cursor-pointer"
              >
                {savingKey === 'modal'
                  ? 'Saving...'
                  : editingPkgId
                    ? 'Save Changes'
                    : 'Add Package'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
