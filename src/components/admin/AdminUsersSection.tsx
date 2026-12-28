import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Check,
  DollarSign,
  Mail,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import type { UserProfile } from '../../types/store';
import {
  PRIMARY_ADMIN_EMAIL,
  applyWalletAdjustment,
  filterAdminUsers,
  validateWalletAdjustment,
} from '../../utils/adminLogic';
import { formatBdt } from '../../utils/orderLogic';
import {
  formatAdminUserDisplayEmail,
  getDisplaySignInMethod,
  getUserAvatarInitials,
  isLegacyPlaceholderEmail,
  isSafeAvatarUrl,
  isValidRealEmail,
} from '../../utils/userProfileSync';

function UserAvatar({
  displayName,
  photoURL,
}: {
  displayName: string;
  photoURL?: string;
}) {
  const [failed, setFailed] = useState(false);
  const showImage = isSafeAvatarUrl(photoURL) && !failed;

  if (showImage) {
    return (
      <img
        src={photoURL}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-9 h-9 rounded-full object-cover shrink-0 border border-[var(--card-border)] bg-slate-100"
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className="w-9 h-9 rounded-full shrink-0 border border-[var(--primary-border-soft)] bg-[var(--primary-light)] text-[var(--primary-text)] text-xs font-bold flex items-center justify-center select-none"
    >
      {getUserAvatarInitials(displayName)}
    </div>
  );
}

function SignInMethodBadge({ user }: { user: UserProfile }) {
  const { method, inferred } = getDisplaySignInMethod(user);

  if (method === 'google') {
    return (
      <span
        title={
          inferred
            ? 'Inferred from Google profile picture'
            : 'Signed in with Google'
        }
        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold border border-blue-200 bg-blue-50 text-blue-700 whitespace-nowrap"
      >
        <svg className="w-3 h-3 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.14H1.02v3.14C3.03 21.15 7.21 24 12 24z"
          />
          <path
            fill="#FBBC05"
            d="M5.03 14.03c-.25-.74-.39-1.53-.39-2.34s.14-1.6.39-2.34V6.21H1.02C.37 7.51 0 8.98 0 10.69s.37 3.18 1.02 4.48l4.01-3.14z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.09 15.3 0 12 0 7.21 0 3.03 2.85 1.02 6.83l4.01 3.14c.98-2.95 3.73-5.22 6.97-5.22z"
          />
        </svg>
        <span>Google</span>
      </span>
    );
  }

  if (method === 'password') {
    return (
      <span
        title="Signed in with Email and Password"
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border border-[var(--primary-border-soft)] bg-[var(--primary-light)] text-[var(--primary-text)] whitespace-nowrap"
      >
        <Mail className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>Email</span>
      </span>
    );
  }

  return (
    <span
      title="Sign-in method not recorded yet"
      className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border border-[var(--card-border)] bg-slate-100 text-slate-600 whitespace-nowrap"
    >
      Unknown
    </span>
  );
}

interface AdminUsersSectionProps {
  users: UserProfile[];
  recoveredEmailsByUid?: Record<string, string>;
  currentAdminUid: string;
  onAdjustWallet: (
    uid: string,
    mode: 'add' | 'subtract',
    amount: number
  ) => Promise<void>;
  onToggleBan: (uid: string, nextBanned: boolean) => Promise<void>;
  onToggleAdminRole?: (
    uid: string,
    email: string,
    nextIsAdmin: boolean
  ) => Promise<void>;
  onFixGoogleEmails?: () => Promise<number>;
}

export function AdminUsersSection({
  users,
  recoveredEmailsByUid = {},
  currentAdminUid,
  onAdjustWallet,
  onToggleBan,
  onToggleAdminRole,
  onFixGoogleEmails,
}: AdminUsersSectionProps) {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [fixingEmails, setFixingEmails] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const autoFixedRef = useRef<boolean>(false);

  const [walletModalUser, setWalletModalUser] = useState<UserProfile | null>(
    null
  );
  const [adjustMode, setAdjustMode] = useState<'add' | 'subtract'>('add');
  const [amountStr, setAmountStr] = useState<string>('100');
  const [modalError, setModalError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const withRecovered = users.map((u) => {
      if (isValidRealEmail(u.email)) return u;
      const recovered = recoveredEmailsByUid[u.uid];
      return isValidRealEmail(recovered) ? { ...u, email: recovered } : u;
    });
    return filterAdminUsers(withRecovered, searchQuery);
  }, [users, recoveredEmailsByUid, searchQuery]);

  const affectedGoogleUsersCount = useMemo(
    () =>
      users.filter(
        (u) =>
          isLegacyPlaceholderEmail(u.email) ||
          (!isValidRealEmail(u.email) && isValidRealEmail(recoveredEmailsByUid[u.uid]))
      ).length,
    [users, recoveredEmailsByUid]
  );

  const handleFixGoogleEmails = useCallback(
    async (silentIfZero = false) => {
      if (!onFixGoogleEmails || fixingEmails) return;
      setErrorMsg(null);
      if (!silentIfZero) {
        setSuccessMsg(null);
      }
      setFixingEmails(true);
      try {
        const fixedCount = await onFixGoogleEmails();
        if (fixedCount > 0) {
          setSuccessMsg(
            `Updated ${fixedCount} Google account${fixedCount === 1 ? '' : 's'} in Firestore.`
          );
        } else if (!silentIfZero) {
          setSuccessMsg(
            'All user accounts are already clean — no placeholder emails found.'
          );
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Unable to repair legacy Google emails.'
        );
      } finally {
        setFixingEmails(false);
      }
    },
    [onFixGoogleEmails, fixingEmails]
  );

  useEffect(() => {
    if (autoFixedRef.current) return;
    if (!onFixGoogleEmails || affectedGoogleUsersCount === 0) return;
    autoFixedRef.current = true;
    void handleFixGoogleEmails(true);
  }, [onFixGoogleEmails, affectedGoogleUsersCount, handleFixGoogleEmails]);

  const openWalletModal = (user: UserProfile) => {
    setModalError(null);
    setAdjustMode('add');
    setAmountStr('100');
    setWalletModalUser(user);
  };

  const handleWalletSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!walletModalUser) return;
    setModalError(null);
    setErrorMsg(null);
    setSuccessMsg(null);

    const amount = Number(amountStr);
    const check = validateWalletAdjustment(
      walletModalUser.walletBalance,
      adjustMode,
      amount
    );
    if (!check.valid) {
      setModalError(check.error ?? 'Check amount.');
      return;
    }

    setBusyUid(walletModalUser.uid);
    try {
      await onAdjustWallet(walletModalUser.uid, adjustMode, Math.round(amount));
      setSuccessMsg(
        `${adjustMode === 'add' ? 'Added' : 'Subtracted'} ${formatBdt(
          Math.round(amount)
        )} ${adjustMode === 'add' ? 'to' : 'from'} ${walletModalUser.displayName}'s wallet.`
      );
      setWalletModalUser(null);
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : 'Unable to adjust wallet.'
      );
    } finally {
      setBusyUid(null);
    }
  };

  const handleBanToggle = async (target: UserProfile) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    const nextBanned = !target.isBanned;
    setBusyUid(target.uid);
    try {
      await onToggleBan(target.uid, nextBanned);
      setSuccessMsg(
        nextBanned
          ? `${target.displayName} has been banned.`
          : `${target.displayName} has been unbanned.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to update user status.'
      );
    } finally {
      setBusyUid(null);
    }
  };

  const handleRoleToggle = async (target: UserProfile) => {
    if (!onToggleAdminRole) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    const nextIsAdmin = target.role !== 'admin';
    setBusyUid(target.uid);
    try {
      await onToggleAdminRole(target.uid, target.email, nextIsAdmin);
      setSuccessMsg(
        nextIsAdmin
          ? `${target.displayName} is now an Admin (synced to Firestore & RTDB).`
          : `${target.displayName} has been changed to User.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to update user role.'
      );
    } finally {
      setBusyUid(null);
    }
  };

  const isRootProtected = (u: UserProfile) =>
    u.uid === currentAdminUid ||
    u.email.trim().toLowerCase() === PRIMARY_ADMIN_EMAIL;

  const isProtectedAdmin = (u: UserProfile) =>
    isRootProtected(u) || u.role === 'admin';

  return (
    <section aria-label="User Management" className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            User Management
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            View registered accounts ({users.length}), adjust wallet balances, and ban or unban users.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full md:w-auto">
          {onFixGoogleEmails && (
            <button
              type="button"
              disabled={fixingEmails}
              onClick={() => void handleFixGoogleEmails(false)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-[var(--card-bg)] hover:bg-[var(--surface-subtle)] text-slate-800 cursor-pointer disabled:opacity-50 shrink-0"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${fixingEmails ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>
                {fixingEmails
                  ? 'Fixing...'
                  : affectedGoogleUsersCount > 0
                    ? `Fix Google Emails (${affectedGoogleUsersCount})`
                    : 'Fix Google Emails'}
              </span>
            </button>
          )}

          <div className="relative w-full md:w-72 shrink-0">
            <label htmlFor="admin-users-search" className="sr-only">
              Search users by name, email, or phone
            </label>
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="admin-users-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, email, or phone..."
              className="w-full pl-9 pr-8 py-2 text-sm bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear user search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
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

      {filtered.length === 0 ? (
        <div className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl p-10 text-center text-sm text-slate-500">
          No registered users match your search.
        </div>
      ) : (
        <>
          {/* Mobile Cards */}
          <div className="lg:hidden space-y-3">
            {filtered.map((u) => {
              const protectedUser = isProtectedAdmin(u);
              const displayEmail = formatAdminUserDisplayEmail(
                u.email,
                recoveredEmailsByUid[u.uid]
              );
              return (
                <article
                  key={u.uid}
                  className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <UserAvatar
                        displayName={u.displayName}
                        photoURL={u.photoURL}
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-slate-900 truncate">
                          {u.displayName}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {displayEmail}
                        </p>
                        <div className="mt-1.5">
                          <SignInMethodBadge user={u} />
                        </div>
                        {u.phone && (
                          <p className="text-xs font-mono-tabular text-slate-600 mt-1">
                            {u.phone}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono-tabular text-sm font-bold text-[var(--primary-text)]">
                        {formatBdt(u.walletBalance)}
                      </p>
                      <p
                        className={`text-xs font-semibold ${
                          u.isBanned ? 'text-rose-600' : 'text-emerald-700'
                        }`}
                      >
                        {u.isBanned ? 'Banned' : u.role === 'admin' ? 'Admin' : 'Active'}
                      </p>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openWalletModal(u)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-[var(--primary-light)] hover:brightness-95 text-[var(--primary-text)] text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      <DollarSign className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Adjust Wallet</span>
                    </button>

                    {onToggleAdminRole && !isRootProtected(u) && (
                      <button
                        type="button"
                        disabled={busyUid === u.uid}
                        onClick={() => void handleRoleToggle(u)}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer disabled:opacity-50 ${
                          u.role === 'admin'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-[var(--surface-subtle)] text-slate-700 border-[var(--card-border)]'
                        }`}
                      >
                        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {u.role === 'admin' ? 'Remove Admin' : 'Make Admin'}
                        </span>
                      </button>
                    )}

                    {!protectedUser && (
                      <button
                        type="button"
                        disabled={busyUid === u.uid}
                        onClick={() => void handleBanToggle(u)}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                          u.isBanned
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-rose-50 text-rose-700 border-rose-200'
                        }`}
                      >
                        {u.isBanned ? (
                          <>
                            <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Unban</span>
                          </>
                        ) : (
                          <>
                            <Ban className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Ban User</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden lg:block bg-[var(--card-bg)] border border-[var(--card-border)] glass-card rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[var(--surface-subtle)] border-b border-[var(--card-border)] text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    <th className="py-3 px-4">User</th>
                    <th className="py-3 px-4 whitespace-nowrap">Sign-In Method</th>
                    <th className="py-3 px-4">Phone / Default UID</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4 text-right">Wallet Balance</th>
                    <th className="py-3 px-4">Account Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filtered.map((u) => {
                    const protectedUser = isProtectedAdmin(u);
                    const displayEmail = formatAdminUserDisplayEmail(
                      u.email,
                      recoveredEmailsByUid[u.uid]
                    );
                    return (
                      <tr key={u.uid} className="hover:bg-[var(--surface-subtle)]/70">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <UserAvatar
                              displayName={u.displayName}
                              photoURL={u.photoURL}
                            />
                            <div className="min-w-0">
                              <p className="font-semibold text-sm text-slate-900 truncate">
                                {u.displayName}
                              </p>
                              <p className="text-[11px] text-slate-500 truncate">
                                {displayEmail}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <SignInMethodBadge user={u} />
                        </td>
                        <td className="py-3 px-4 font-mono-tabular text-slate-600">
                          <p>{u.phone || '—'}</p>
                          {u.defaultFreeFireUid && (
                            <p className="text-[11px] text-slate-400">
                              FF: {u.defaultFreeFireUid}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {u.role === 'admin' ||
                          u.email.trim().toLowerCase() === PRIMARY_ADMIN_EMAIL ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-[var(--primary-text)]">
                              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Admin</span>
                            </span>
                          ) : (
                            <span className="text-slate-600">User</span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono-tabular font-bold text-slate-900 text-right whitespace-nowrap">
                          {formatBdt(u.walletBalance)}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`font-semibold ${
                              u.isBanned ? 'text-rose-600' : 'text-emerald-700'
                            }`}
                          >
                            {u.isBanned ? 'Banned' : 'Active'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openWalletModal(u)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[var(--primary-light)] hover:brightness-95 text-[var(--primary-text)] font-semibold rounded-lg cursor-pointer"
                            >
                              <DollarSign className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Wallet</span>
                            </button>

                            {onToggleAdminRole && (
                              <button
                                type="button"
                                disabled={isRootProtected(u) || busyUid === u.uid}
                                onClick={() => void handleRoleToggle(u)}
                                title={
                                  isRootProtected(u)
                                    ? 'Primary admin or active session cannot be demoted'
                                    : undefined
                                }
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold rounded-lg border cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                                  u.role === 'admin'
                                    ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                                    : 'bg-[var(--card-bg)] text-slate-700 border-[var(--card-border)] hover:bg-[var(--surface-subtle)]'
                                }`}
                              >
                                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>
                                  {u.role === 'admin' ? 'Demote' : 'Make Admin'}
                                </span>
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={protectedUser || busyUid === u.uid}
                              onClick={() => void handleBanToggle(u)}
                              title={
                                protectedUser
                                  ? 'Admin accounts cannot be banned'
                                  : undefined
                              }
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold rounded-lg border cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                                u.isBanned
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                  : 'bg-[var(--card-bg)] text-rose-600 border-[var(--card-border)] hover:border-rose-300'
                              }`}
                            >
                              {u.isBanned ? 'Unban' : 'Ban'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Wallet Adjustment Modal */}
      {walletModalUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="wallet-adjust-title"
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
        >
          <div className="bg-[var(--card-bg)] border border-[var(--card-border)] glass-modal rounded-2xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h2
                  id="wallet-adjust-title"
                  className="font-display text-lg font-bold text-slate-900"
                >
                  Adjust Wallet Balance
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {walletModalUser.displayName} (
                  {formatAdminUserDisplayEmail(
                    walletModalUser.email,
                    recoveredEmailsByUid[walletModalUser.uid]
                  )}
                  )
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWalletModalUser(null)}
                aria-label="Close wallet dialog"
                className="p-1.5 text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleWalletSubmit} className="mt-4 space-y-4">
              <div className="p-3 bg-[var(--surface-subtle)] border border-[var(--card-border)] rounded-xl flex items-center justify-between text-xs">
                <span className="text-slate-600">Current Balance</span>
                <span className="font-mono-tabular font-bold text-slate-900 text-sm">
                  {formatBdt(walletModalUser.walletBalance)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAdjustMode('add')}
                  className={`py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                    adjustMode === 'add'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-[var(--card-bg)] text-slate-700 border-[var(--card-border)]'
                  }`}
                >
                  + Add Money
                </button>
                <button
                  type="button"
                  onClick={() => setAdjustMode('subtract')}
                  className={`py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                    adjustMode === 'subtract'
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-[var(--card-bg)] text-slate-700 border-[var(--card-border)]'
                  }`}
                >
                  - Subtract Money
                </button>
              </div>

              <div>
                <label
                  htmlFor="wallet-adjust-amount"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Amount (BDT)
                </label>
                <input
                  id="wallet-adjust-amount"
                  type="number"
                  min={1}
                  max={100000}
                  value={amountStr}
                  onChange={(e) => setAmountStr(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-mono-tabular bg-[var(--card-bg)] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                />
              </div>

              {Number.isFinite(Number(amountStr)) && Number(amountStr) > 0 && (
                <div className="p-3 bg-[var(--primary-light)] border border-[var(--primary-border-soft)] rounded-xl flex items-center justify-between text-xs">
                  <span className="text-[var(--primary-text)] font-medium">
                    New Balance Preview
                  </span>
                  <span className="font-mono-tabular font-bold text-[var(--primary-dark)] text-sm">
                    {formatBdt(
                      applyWalletAdjustment(
                        walletModalUser.walletBalance,
                        adjustMode,
                        Number(amountStr)
                      )
                    )}
                  </span>
                </div>
              )}

              {modalError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700"
                >
                  {modalError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setWalletModalUser(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyUid === walletModalUser.uid}
                  className="px-5 py-2 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  {busyUid === walletModalUser.uid
                    ? 'Updating...'
                    : 'Apply Adjustment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
