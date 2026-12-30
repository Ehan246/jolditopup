import {
  ArrowLeft,
  LifeBuoy,
  LogIn,
  ShoppingBag,
  User as UserIcon,
  Wallet,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  DepositMethodConfig,
  DepositRecord,
  GeneralSettings,
  MfsChannel,
  OrderRecord,
  PaymentMethodConfig,
  RefundRequest,
  SupportSettings,
  SupportTicket,
  UserProfile,
} from '../types/store';
import { formatBdt } from '../utils/orderLogic';
import { MyOrdersView } from './MyOrdersView';
import { MyProfileView } from './MyProfileView';
import { SupportView } from './SupportView';
import { WalletView } from './WalletView';

export type DashboardTab = 'profile' | 'orders' | 'wallet' | 'support';

interface UserDashboardProps {
  activeTab: DashboardTab;
  onSelectTab: (tab: DashboardTab) => void;
  onBackToStore: () => void;
  user: User | null;
  profile: UserProfile;
  mfsChannels?: MfsChannel[];
  paymentMethods?: PaymentMethodConfig[];
  depositMethods?: DepositMethodConfig[];
  depositMethodsLoading?: boolean;
  depositMethodsError?: string | null;
  onRetryDepositMethods?: () => void;
  orders: OrderRecord[];
  ordersLoading: boolean;
  deposits: DepositRecord[];
  refundRequests: RefundRequest[];
  tickets: SupportTicket[];
  ticketsLoading: boolean;
  supportSettings?: SupportSettings;
  generalSettings?: GeneralSettings;
  brandLogoUrl?: string;
  onProfileUpdated: (next: UserProfile) => void;
  onDepositCompleted: (deposit: DepositRecord, newBalance?: number) => void;
  onTicketSubmitted: (ticket: SupportTicket) => void;
  onRefundRequested: (refund: RefundRequest) => void;
  onRequestSignIn: () => void;
  onToast?: (type: 'success' | 'error', message: string) => void;
}

export function UserDashboard({
  activeTab,
  onSelectTab,
  onBackToStore,
  user,
  profile,
  mfsChannels,
  paymentMethods,
  depositMethods,
  depositMethodsLoading,
  depositMethodsError,
  onRetryDepositMethods,
  orders,
  ordersLoading,
  deposits,
  refundRequests,
  tickets,
  ticketsLoading,
  supportSettings,
  generalSettings,
  brandLogoUrl,
  onProfileUpdated,
  onDepositCompleted,
  onTicketSubmitted,
  onRefundRequested,
  onRequestSignIn,
  onToast,
}: UserDashboardProps) {
  const isDarkTab = true;
  if (!user) {
    return (
      <section
        aria-label="User authentication required"
        className={`max-w-md mx-auto my-12 p-8 border rounded-2xl text-center space-y-4 ${
          isDarkTab
            ? 'bg-[var(--card-bg-dark)] border-[var(--card-border-dark)] glass-card-dark shadow-2xl'
            : 'bg-[var(--card-bg)] border-[var(--card-border)] glass-card shadow-sm'
        }`}
      >
        <div
          className={`w-12 h-12 mx-auto rounded-full flex items-center justify-center ${
            isDarkTab
              ? 'border theme-badge-soft'
              : 'bg-[var(--primary-light)] text-[var(--primary-text)]'
          }`}
        >
          <UserIcon className="w-6 h-6" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <h2
            className={`text-xl font-bold ${
              isDarkTab ? 'text-white' : 'text-slate-900'
            }`}
          >
            Sign in to your account
          </h2>
          <p
            className={`text-sm ${
              isDarkTab ? 'text-slate-400' : 'text-slate-600'
            }`}
          >
            Please sign in to access your dashboard.
          </p>
        </div>
        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            onClick={onRequestSignIn}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 theme-btn-primary text-sm font-semibold rounded-xl transition-colors cursor-pointer"
          >
            <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Sign In / Register</span>
          </button>
          <button
            type="button"
            onClick={onBackToStore}
            className={`w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-medium rounded-xl transition-colors cursor-pointer ${
              isDarkTab
                ? 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Return to Store</span>
          </button>
        </div>
      </section>
    );
  }

  const openTicketsCount = tickets.filter((t) => t.status !== 'Resolved').length;

  const tabs: {
    id: DashboardTab;
    label: string;
    icon: typeof UserIcon;
    count?: string;
  }[] = [
    { id: 'profile', label: 'My Profile', icon: UserIcon },
    {
      id: 'orders',
      label: 'My Orders',
      icon: ShoppingBag,
      count: orders.length > 0 ? String(orders.length) : undefined,
    },
    {
      id: 'wallet',
      label: 'Wallet',
      icon: Wallet,
      count: formatBdt(profile.walletBalance),
    },
    {
      id: 'support',
      label: 'Support',
      icon: LifeBuoy,
      count: openTicketsCount > 0 ? String(openTicketsCount) : undefined,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top User Panel Bar */}
      <div
        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b ${
          isDarkTab ? 'border-slate-800' : 'border-[var(--card-border)]'
        }`}
      >
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToStore}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 border rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              isDarkTab
                ? 'bg-slate-900 border-slate-800 hover:border-[var(--primary-border)] hover:text-white text-slate-200'
                : 'bg-[var(--card-bg)] border-[var(--card-border)] hover:border-[var(--primary-border-soft)] hover:text-[var(--primary-text)] text-slate-700'
            }`}
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Top-Up Store</span>
          </button>
          <div>
            <p
              className={`text-xs font-medium ${
                isDarkTab ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              User Dashboard
            </p>
            <p
              className={`font-display text-lg font-bold ${
                isDarkTab ? 'text-white' : 'text-slate-900'
              }`}
            >
              {profile.displayName}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-left sm:text-right">
            <p
              className={`text-[11px] font-medium ${
                isDarkTab ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              Wallet Balance
            </p>
            <p
              className={`font-mono-tabular text-base font-bold ${
                isDarkTab ? 'text-[var(--primary-light)]' : 'text-[var(--primary-text)]'
              }`}
            >
              {formatBdt(profile.walletBalance)}
            </p>
          </div>
        </div>
      </div>

      {/* Mobile / Tablet Horizontal Tabs */}
      <nav
        aria-label="User dashboard sections"
        className="lg:hidden grid grid-cols-2 sm:grid-cols-4 gap-2"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              aria-current={active ? 'page' : undefined}
              className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold border whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--primary-color)] text-[var(--primary-on)] border-[var(--primary-border)]'
                  : isDarkTab
                    ? 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                    : 'bg-[var(--card-bg)] text-slate-700 border-[var(--card-border)] hover:border-slate-300'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Desktop Sidebar Navigation */}
        <aside
          className={`hidden lg:block lg:col-span-3 lg:sticky lg:top-24 border rounded-2xl p-3 ${
            isDarkTab
              ? 'bg-[var(--card-bg-dark)] border-[var(--card-border-dark)] glass-card-dark'
              : 'bg-[var(--card-bg)] border-[var(--card-border)] glass-card'
          }`}
        >
          <nav aria-label="User dashboard navigation" className="space-y-1">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectTab(tab.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--primary-color)] text-[var(--primary-on)]'
                      : isDarkTab
                        ? 'text-slate-300 hover:bg-slate-800 hover:text-white'
                        : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{tab.label}</span>
                  </span>
                  {tab.count && (
                    <span
                      className={`font-mono-tabular text-xs ${
                        active
                          ? 'opacity-90'
                          : isDarkTab
                            ? 'text-slate-400'
                            : 'text-slate-500'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Active Dashboard Panel */}
        <div className="lg:col-span-9 min-w-0">
          {activeTab === 'profile' && (
            <MyProfileView
              user={user}
              profile={profile}
              ordersCount={orders.length}
              openTicketsCount={openTicketsCount}
              onProfileUpdated={onProfileUpdated}
              onRequestSignIn={onRequestSignIn}
              onSwitchTab={onSelectTab}
            />
          )}

          {activeTab === 'orders' && (
            <MyOrdersView
              user={user}
              orders={orders}
              refundRequests={refundRequests}
              paymentMethods={paymentMethods}
              isBanned={Boolean(profile.isBanned)}
              loading={ordersLoading}
              isSignedIn={Boolean(user)}
              onBrowseStore={onBackToStore}
              onRefundRequested={onRefundRequested}
            />
          )}

          {activeTab === 'wallet' && (
            <WalletView
              user={user}
              walletBalance={profile.walletBalance}
              depositMethods={depositMethods}
              depositMethodsLoading={depositMethodsLoading}
              depositMethodsError={depositMethodsError}
              onRetryDepositMethods={onRetryDepositMethods}
              mfsChannels={mfsChannels}
              generalSettings={generalSettings}
              brandLogoUrl={brandLogoUrl}
              isBanned={Boolean(profile.isBanned)}
              orders={orders}
              deposits={deposits}
              refundRequests={refundRequests}
              onDepositCompleted={onDepositCompleted}
              onToast={onToast}
            />
          )}

          {activeTab === 'support' && (
            <SupportView
              user={user}
              profile={profile}
              orders={orders}
              tickets={tickets}
              ticketsLoading={ticketsLoading}
              supportSettings={supportSettings}
              onTicketSubmitted={onTicketSubmitted}
            />
          )}
        </div>
      </div>
    </div>
  );
}
