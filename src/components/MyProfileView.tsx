import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Gamepad2,
  LogIn,
  Mail,
  MapPin,
  Phone,
  Save,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { updateUserProfileDetails } from '../services/storeService';
import type { UserProfile } from '../types/store';
import { validateProfileForm } from '../utils/dashboardLogic';
import { formatBdt } from '../utils/orderLogic';

interface MyProfileViewProps {
  user: User | null;
  profile: UserProfile;
  ordersCount: number;
  openTicketsCount: number;
  onProfileUpdated: (next: UserProfile) => void;
  onRequestSignIn: () => void;
  onSwitchTab: (tab: 'orders' | 'wallet' | 'support') => void;
}

export function MyProfileView({
  user,
  profile,
  ordersCount,
  openTicketsCount,
  onProfileUpdated,
  onRequestSignIn,
  onSwitchTab,
}: MyProfileViewProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [phone, setPhone] = useState(profile.phone ?? '');
  const [address, setAddress] = useState(profile.address ?? '');
  const [defaultFreeFireUid, setDefaultFreeFireUid] = useState(
    profile.defaultFreeFireUid ?? ''
  );
  const [defaultPubgUid, setDefaultPubgUid] = useState(
    profile.defaultPubgUid ?? ''
  );
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setPhone(profile.phone ?? '');
    setAddress(profile.address ?? '');
    setDefaultFreeFireUid(profile.defaultFreeFireUid ?? '');
    setDefaultPubgUid(profile.defaultPubgUid ?? '');
  }, [
    profile.displayName,
    profile.phone,
    profile.address,
    profile.defaultFreeFireUid,
    profile.defaultPubgUid,
  ]);

  const initials = (profile.displayName || 'JT')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const check = validateProfileForm(
      displayName,
      phone,
      defaultFreeFireUid,
      defaultPubgUid,
      address
    );
    if (!check.valid) {
      setErrorMsg(check.error ?? 'Check your profile details.');
      return;
    }

    setSaving(true);
    try {
      const updated = await updateUserProfileDetails(
        user,
        {
          displayName,
          phone,
          address,
          defaultFreeFireUid,
          defaultPubgUid,
        },
        profile.walletBalance,
        profile.role ?? 'user',
        Boolean(profile.isBanned)
      );
      onProfileUpdated(updated);
      setSuccessMsg('Profile changes saved to your JoldiTopUp account.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not update profile.'
      );
    } finally {
      setSaving(false);
    }
  };

  if (!user) {
    return (
      <section
        aria-label="Account sign in required"
        className="max-w-md mx-auto my-12 p-8 bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl text-center space-y-4 shadow-xl"
      >
        <div className="w-12 h-12 mx-auto rounded-full theme-badge-soft border flex items-center justify-center">
          <UserIcon className="w-6 h-6" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <h2 className="text-xl font-bold text-white">Sign in to your account</h2>
          <p className="text-sm text-slate-400">Please sign in to access your dashboard.</p>
        </div>
        <div className="pt-2">
          <button
            type="button"
            onClick={onRequestSignIn}
            className="inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
          >
            <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Sign In / Register</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <section aria-label="My Profile" className="space-y-6">
      {/* Account Summary Header */}
      <div className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          {profile.photoURL ? (
            <img
              src={profile.photoURL}
              alt={profile.displayName}
              className="w-14 h-14 rounded-2xl object-cover border border-[var(--card-border-dark)] shrink-0"
            />
          ) : (
            <div className="w-14 h-14 rounded-2xl bg-[var(--primary-color)] text-white font-display text-lg font-bold flex items-center justify-center shrink-0">
              {initials || 'JT'}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-xl sm:text-2xl font-bold text-white truncate">
                {profile.displayName || user.displayName || 'My Profile'}
              </h1>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300">
                <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Account Active</span>
              </span>
            </div>
            <p className="mt-0.5 text-sm text-slate-400 flex items-center gap-1.5 min-w-0">
              <Mail className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
              <span className="break-words">
                {profile.email || user.email || ''}
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* KPI Quick Navigation Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onSwitchTab('wallet')}
          className="text-left bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark hover:border-[var(--primary-accent-light)] rounded-2xl p-4 sm:p-5 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-400">Joldi Wallet Balance</p>
          <p className="mt-1 font-mono-tabular text-2xl font-bold text-[var(--primary-accent-light)]">
            {formatBdt(profile.walletBalance)}
          </p>
          <p className="mt-1 text-xs font-semibold text-[var(--primary-light)]">
            Add Money via bKash / Nagad
          </p>
        </button>

        <button
          type="button"
          onClick={() => onSwitchTab('orders')}
          className="text-left bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark hover:border-[var(--primary-accent-light)] rounded-2xl p-4 sm:p-5 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-400">Placed Orders</p>
          <p className="mt-1 font-mono-tabular text-2xl font-bold text-white">
            {ordersCount}
          </p>
          <p className="mt-1 text-xs font-semibold text-slate-400">
            Track status &amp; Player IDs
          </p>
        </button>

        <button
          type="button"
          onClick={() => onSwitchTab('support')}
          className="text-left bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark hover:border-[var(--primary-accent-light)] rounded-2xl p-4 sm:p-5 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-400">Support Tickets</p>
          <p className="mt-1 font-mono-tabular text-2xl font-bold text-white">
            {openTicketsCount}
          </p>
          <p className="mt-1 text-xs font-semibold text-slate-400">
            Open tickets or contact admin
          </p>
        </button>
      </div>

      {/* Edit Profile & Gaming UIDs Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-card-dark rounded-2xl p-5 sm:p-6 space-y-5"
      >
        <div>
          <h2 className="font-display text-lg font-bold text-white">
            Personal Info &amp; Saved Player IDs
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Save your default Free Fire and PUBG Player IDs to auto-fill checkout forms.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="profile-name-input"
              className="block text-sm font-medium text-slate-200 mb-1.5"
            >
              Full Name
            </label>
            <div className="relative">
              <UserIcon
                className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="profile-name-input"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Your full name"
                maxLength={80}
                className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] text-white placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="profile-phone-input"
              className="block text-sm font-medium text-slate-200 mb-1.5"
            >
              Phone / WhatsApp Number
            </label>
            <div className="relative">
              <Phone
                className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="profile-phone-input"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="01712345678"
                maxLength={20}
                className="w-full pl-9 pr-3.5 py-2.5 text-sm font-mono-tabular bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] text-white placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
            </div>
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="profile-address-input"
              className="block text-sm font-medium text-slate-200 mb-1.5"
            >
              Billing Address
            </label>
            <div className="relative">
              <MapPin
                className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="profile-address-input"
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="House, Road, Area, City (auto-fills checkout)"
                maxLength={300}
                className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] text-white placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="profile-ff-uid-input"
              className="block text-sm font-medium text-slate-200 mb-1.5"
            >
              Default Free Fire Player UID
            </label>
            <div className="relative">
              <Gamepad2
                className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="profile-ff-uid-input"
                type="text"
                inputMode="numeric"
                value={defaultFreeFireUid}
                onChange={(e) => setDefaultFreeFireUid(e.target.value)}
                placeholder="e.g. 2448910532"
                maxLength={32}
                className="w-full pl-9 pr-3.5 py-2.5 text-sm font-mono-tabular bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] text-white placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="profile-pubg-uid-input"
              className="block text-sm font-medium text-slate-200 mb-1.5"
            >
              Default PUBG Character ID
            </label>
            <div className="relative">
              <Gamepad2
                className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="profile-pubg-uid-input"
                type="text"
                inputMode="numeric"
                value={defaultPubgUid}
                onChange={(e) => setDefaultPubgUid(e.target.value)}
                placeholder="e.g. 5129048811"
                maxLength={32}
                className="w-full pl-9 pr-3.5 py-2.5 text-sm font-mono-tabular bg-[var(--page-bg-dark)] border border-[var(--card-border-dark)] text-white placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
            </div>
          </div>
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

        <div className="flex items-center justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] disabled:opacity-60 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{saving ? 'Saving Profile...' : 'Save Changes'}</span>
          </button>
        </div>
      </form>
    </section>
  );
}
