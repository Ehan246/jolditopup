import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  LayoutDashboard,
  LifeBuoy,
  Loader2,
  LogIn,
  LogOut,
  Menu,
  PlusCircle,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  User as UserIcon,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { formatBdt } from '../utils/orderLogic';
import {
  getAuthenticatedUserMenuItems,
  getDesktopNavLinks,
  resolveNavbarAuthState,
  shouldShowMobileHamburger,
  type NavbarLinkItem,
} from '../utils/navbarLogic';

export type AppView =
  | 'home'
  | 'product'
  | 'cart'
  | 'checkout'
  | 'payment'
  | 'payment-success'
  | 'order-success'
  | 'profile'
  | 'orders'
  | 'wallet'
  | 'support'
  | 'terms'
  | 'refund'
  | 'privacy'
  | 'about'
  | 'admin'
  | 'admin-login';

interface NavbarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  onScrollToGames?: () => void;
  user: User | null;
  isAdmin?: boolean;
  walletBalance: number;
  cartCount?: number;
  authLoading: boolean;
  onSignIn: (mode?: 'login' | 'register') => void;
  onSignOut: () => void;
  faviconUrl?: string;
  logoUrl?: string;
  siteTitle?: string;
}

export function Navbar({
  activeView,
  onNavigate,
  onScrollToGames,
  user,
  isAdmin = false,
  walletBalance,
  cartCount = 0,
  authLoading,
  onSignIn,
  onSignOut,
  faviconUrl,
  logoUrl,
  siteTitle,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [liveFavicon, setLiveFavicon] = useState<string>(faviconUrl || '');
  const [liveLogo, setLiveLogo] = useState<string>(logoUrl || '');
  const [liveSiteTitle, setLiveSiteTitle] = useState<string>(siteTitle || '');
  const [faviconLoadError, setFaviconLoadError] = useState(false);
  const [logoLoadError, setLogoLoadError] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);

  const authState = resolveNavbarAuthState(authLoading, user);
  const showHamburger = shouldShowMobileHamburger(authState);
  const desktopLinks = getDesktopNavLinks(authState);
  const userMenuItems = getAuthenticatedUserMenuItems(isAdmin);

  useEffect(() => {
    setAccountMenuOpen(false);
    setMobileMenuOpen(false);
  }, [user?.uid, authLoading]);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (
        accountMenuRef.current &&
        !accountMenuRef.current.contains(event.target as Node)
      ) {
        setAccountMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [accountMenuOpen]);

  useEffect(() => {
    if (faviconUrl !== undefined) {
      setLiveFavicon(faviconUrl);
      setFaviconLoadError(false);
    }
  }, [faviconUrl]);

  useEffect(() => {
    if (logoUrl !== undefined) {
      setLiveLogo(logoUrl);
      setLogoLoadError(false);
    }
  }, [logoUrl]);

  useEffect(() => {
    if (siteTitle !== undefined) {
      setLiveSiteTitle(siteTitle);
    }
  }, [siteTitle]);

  // Fallback: If not passed as props, fetch directly from RTDB settings in browser
  useEffect(() => {
    if (
      faviconUrl !== undefined &&
      logoUrl !== undefined &&
      siteTitle !== undefined
    ) {
      return;
    }
    let cancelled = false;
    let unsub: (() => void) | undefined;
    void import('../services/realtimeCmsService').then(
      ({ subscribeSiteSettings }) => {
        if (cancelled) return;
        unsub = subscribeSiteSettings((settings) => {
          if (faviconUrl === undefined && settings.faviconUrl) {
            setLiveFavicon(settings.faviconUrl);
            setFaviconLoadError(false);
          }
          if (logoUrl === undefined && settings.logoUrl) {
            setLiveLogo(settings.logoUrl);
            setLogoLoadError(false);
          }
          if (siteTitle === undefined && settings.siteTitle) {
            setLiveSiteTitle(settings.siteTitle);
          }
        });
      }
    );
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, [faviconUrl, logoUrl, siteTitle]);

  const brandName =
    (liveSiteTitle || '').split(/[—|–]/)[0]?.trim() || 'JoldiTopUp';

  const handleNavClick = (view: AppView) => {
    onNavigate(view);
    setMobileMenuOpen(false);
    setAccountMenuOpen(false);
  };

  const handleDesktopLinkClick = (item: NavbarLinkItem) => {
    if (item.scrollTarget === 'games' && onScrollToGames) {
      onScrollToGames();
      setMobileMenuOpen(false);
      setAccountMenuOpen(false);
      return;
    }
    handleNavClick(item.view);
  };

  const renderMenuIcon = (id: string) => {
    switch (id) {
      case 'profile':
        return (
          <LayoutDashboard
            className="w-4 h-4 text-[var(--primary-text)] shrink-0"
            aria-hidden="true"
          />
        );
      case 'orders':
        return (
          <ShoppingBag
            className="w-4 h-4 text-[var(--text-secondary)] shrink-0"
            aria-hidden="true"
          />
        );
      case 'wallet':
        return (
          <PlusCircle
            className="w-4 h-4 text-emerald-600 shrink-0"
            aria-hidden="true"
          />
        );
      case 'support':
        return (
          <LifeBuoy
            className="w-4 h-4 text-[var(--text-secondary)] shrink-0"
            aria-hidden="true"
          />
        );
      case 'admin':
        return (
          <ShieldCheck
            className="w-4 h-4 text-[var(--primary-text)] shrink-0"
            aria-hidden="true"
          />
        );
      case 'logout':
        return <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />;
      default:
        return null;
    }
  };

  const userDisplayName =
    user?.displayName?.trim() ||
    user?.email?.split('@')[0] ||
    'JoldiTopUp User';

  return (
    <header className="sticky top-0 z-40 bg-[var(--navbar-bg-dark)] backdrop-blur border-b border-[var(--card-border-dark)] glass-navbar-dark shadow-lg shadow-slate-950/30">
      <div className="max-w-6xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4 md:gap-8">
        {/* Zone 1: Site logo/favicon icon + Site Name */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            handleNavClick('home');
          }}
          className="flex items-center gap-1.5 sm:gap-2.5 font-display text-base sm:text-xl font-extrabold tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-accent-light)] rounded group"
        >
          {liveLogo && !logoLoadError ? (
            <img
              src={liveLogo}
              alt=""
              aria-hidden="true"
              className="h-8 max-w-[130px] object-contain rounded-md shrink-0 group-hover:scale-105 transition-transform"
              onError={() => setLogoLoadError(true)}
            />
          ) : liveFavicon && !faviconLoadError ? (
            <img
              src={liveFavicon}
              alt=""
              aria-hidden="true"
              className="w-7 h-7 object-contain rounded-md shrink-0 shadow-xs group-hover:scale-105 transition-transform"
              onError={() => setFaviconLoadError(true)}
            />
          ) : (
            <span
              className="w-7 h-7 rounded-lg bg-[var(--primary-color)] text-[var(--primary-on)] flex items-center justify-center font-bold text-sm shrink-0 shadow-xs"
              aria-hidden="true"
            >
              {brandName.charAt(0).toUpperCase() || 'J'}
            </span>
          )}
          <span>{brandName}</span>
        </a>

        {/* Zone 2: Desktop navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300"
        >
          {desktopLinks.map((item) => {
            const isActive =
              item.id === 'games'
                ? activeView === 'product'
                : activeView === item.view;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleDesktopLinkClick(item)}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-accent-light)] rounded-sm ${
                  isActive
                    ? 'text-[var(--primary-accent-light)] border-[var(--primary-color)] font-semibold'
                    : 'text-slate-200 border-transparent hover:text-white hover:border-[var(--primary-accent-light)]/60'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Auth-aware right controls + Cart */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 relative">
          <button
            type="button"
            onClick={() => handleNavClick('cart')}
            aria-label={
              cartCount > 0
                ? `Open cart (${cartCount} items)`
                : 'Open shopping cart'
            }
            data-testid="navbar-cart-button"
            className={`inline-flex items-center gap-1.5 px-2 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-accent-light)] ${
              activeView === 'cart' ||
              activeView === 'checkout' ||
              activeView === 'payment'
                ? 'bg-[var(--primary-color)] border-[var(--primary-accent-light)]/60 text-[var(--primary-on)]'
                : 'bg-[var(--card-bg-dark)] hover:bg-[var(--surface-subtle-dark)] border-[var(--card-border-dark)] text-slate-100 hover:border-[var(--primary-accent-light)]/60'
            }`}
          >
            <ShoppingCart
              className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0"
              aria-hidden="true"
            />
            <span className="hidden sm:inline">Cart</span>
            <span
              data-testid="navbar-cart-count"
              className={`inline-flex items-center justify-center min-w-[1.2rem] sm:min-w-[1.25rem] h-4.5 sm:h-5 px-1 rounded text-[11px] font-bold font-mono-tabular ${
                activeView === 'cart' ||
                activeView === 'checkout' ||
                activeView === 'payment'
                  ? 'bg-slate-950/30 text-[var(--primary-on)]'
                  : cartCount > 0
                    ? 'bg-[var(--primary-color)] text-[var(--primary-on)]'
                    : 'bg-slate-800 text-slate-200'
              }`}
            >
              {cartCount}
            </span>
          </button>

          {authState === 'loading' && (
            <div
              role="status"
              aria-label="Checking authentication status"
              data-testid="navbar-auth-skeleton"
              className="flex items-center gap-2 shrink-0"
            >
              <div className="hidden sm:block w-16 h-9 rounded-lg theme-skeleton animate-pulse motion-reduce:animate-none" />
              <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--card-bg-dark)] border theme-skeleton-border text-slate-300 text-xs font-medium whitespace-nowrap shrink-0">
                <Loader2
                  className="w-3.5 h-3.5 animate-spin text-[var(--primary-accent-light)] shrink-0"
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">Loading...</span>
              </div>
            </div>
          )}

          {authState === 'unauthenticated' && (
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onSignIn('login')}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-slate-100 hover:text-white hover:bg-[var(--surface-subtle-dark)] border border-[var(--card-border-dark)] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-accent-light)]"
              >
                <LogIn
                  className="hidden sm:inline w-4 h-4 shrink-0"
                  aria-hidden="true"
                />
                <span>Login</span>
              </button>
              <button
                type="button"
                onClick={() => onSignIn('register')}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-bold text-[var(--primary-on)] bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-md shadow-[var(--primary-color)]/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-accent-light)]"
              >
                <UserPlus
                  className="hidden sm:inline w-4 h-4 shrink-0"
                  aria-hidden="true"
                />
                <span>Register</span>
              </button>
            </div>
          )}

          {authState === 'authenticated' && user && (
            <>
              {/* Wallet Balance in Navbar */}
              <button
                type="button"
                onClick={() => handleNavClick('wallet')}
                aria-label={`Wallet balance ${formatBdt(walletBalance)}, click to add money`}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-[var(--primary-accent-light)] bg-[var(--primary-color)]/20 hover:bg-[var(--primary-color)]/30 border border-[var(--primary-border)]/50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-accent-light)]"
              >
                <Wallet
                  className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0"
                  aria-hidden="true"
                />
                <span className="tabular-nums">{formatBdt(walletBalance)}</span>
              </button>

              {/* Desktop User Dropdown Menu */}
              <div ref={accountMenuRef} className="relative hidden md:block">
                <button
                  type="button"
                  onClick={() => setAccountMenuOpen((prev) => !prev)}
                  aria-expanded={accountMenuOpen}
                  aria-haspopup="menu"
                  aria-label="User menu"
                  className="inline-flex items-center gap-2 px-3 py-2 text-sm font-semibold text-[var(--primary-on)] bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-accent-light)]"
                >
                  <UserIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="max-w-[110px] truncate">
                    {userDisplayName}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 shrink-0 transition-transform ${
                      accountMenuOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {accountMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Account options"
                    className="absolute right-0 mt-2 w-64 bg-[var(--card-bg-dark)] border border-[var(--card-border-dark)] glass-modal-dark rounded-xl shadow-2xl p-2.5 z-50 text-slate-100"
                  >
                    <div className="px-2.5 pb-2.5 mb-2 border-b border-[var(--card-border-dark)]">
                      <p className="text-sm font-semibold text-white truncate">
                        {userDisplayName}
                      </p>
                      {user.email && (
                        <p className="text-xs text-slate-400 truncate">
                          {user.email}
                        </p>
                      )}
                      <p className="mt-1.5 text-xs font-medium text-slate-300 flex items-center justify-between">
                        <span>Wallet Balance</span>
                        <span className="font-semibold tabular-nums text-[var(--primary-accent-light)]">
                          {formatBdt(walletBalance)}
                        </span>
                      </p>
                    </div>

                    <div className="space-y-0.5">
                      {userMenuItems.map((item) => {
                        if (item.action === 'logout') {
                          return (
                            <button
                              key={item.id}
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setAccountMenuOpen(false);
                                onSignOut();
                              }}
                              className="w-full flex items-center gap-2.5 px-3 py-2 mt-1 border-t border-[var(--card-border-dark)] pt-2.5 text-sm font-medium text-rose-400 hover:bg-rose-500/15 rounded-lg cursor-pointer whitespace-nowrap"
                            >
                              {renderMenuIcon(item.id)}
                              <span>{item.label}</span>
                            </button>
                          );
                        }

                        const targetView = item.view!;
                        const isActive = activeView === targetView;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            role="menuitem"
                            onClick={() => handleNavClick(targetView)}
                            className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-sm rounded-lg cursor-pointer whitespace-nowrap transition-colors ${
                              item.id === 'admin'
                                ? 'mt-1 font-semibold text-[var(--primary-accent-light)] bg-[var(--primary-color)]/20 hover:bg-[var(--primary-color)]/30'
                                : isActive
                                  ? 'bg-[var(--primary-color)]/20 text-[var(--primary-accent-light)] font-semibold'
                                  : 'text-slate-200 hover:bg-[var(--surface-subtle-dark)] hover:text-white font-medium'
                            }`}
                          >
                            <span className="flex items-center gap-2.5">
                              {renderMenuIcon(item.id)}
                              <span>{item.label}</span>
                            </span>
                            {item.id === 'wallet' && (
                              <span className="text-xs font-semibold tabular-nums text-[var(--primary-accent-light)]">
                                {formatBdt(walletBalance)}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Mobile Hamburger Icon */}
              {showHamburger && (
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen((prev) => !prev)}
                  aria-label={
                    mobileMenuOpen
                      ? 'Close account navigation menu'
                      : 'Open account navigation menu'
                  }
                  aria-expanded={mobileMenuOpen}
                  className="md:hidden p-2 text-slate-100 hover:bg-[var(--surface-subtle-dark)] rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-accent-light)]"
                >
                  {mobileMenuOpen ? (
                    <X className="w-5 h-5" aria-hidden="true" />
                  ) : (
                    <Menu className="w-5 h-5" aria-hidden="true" />
                  )}
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {showHamburger && mobileMenuOpen && user && (
        <nav
          aria-label="Mobile account navigation"
          className="md:hidden border-t border-[var(--card-border-dark)] bg-[var(--card-bg-dark)] glass-card-dark px-4 py-3 shadow-2xl flex flex-col gap-1 text-slate-100"
        >
          <div className="px-3 py-2.5 mb-1.5 rounded-xl bg-[var(--surface-subtle-dark)] border border-[var(--card-border-dark)] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white truncate">
                {userDisplayName}
              </p>
              {user.email && (
                <p className="text-xs text-slate-400 truncate">{user.email}</p>
              )}
            </div>
            <div className="text-right shrink-0">
              <p className="text-[11px] font-medium text-slate-400">Wallet</p>
              <p className="text-sm font-bold tabular-nums text-[var(--primary-accent-light)]">
                {formatBdt(walletBalance)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleNavClick('home')}
            className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
              activeView === 'home'
                ? 'bg-[var(--primary-color)]/20 text-[var(--primary-accent-light)] font-semibold'
                : 'text-slate-200 hover:bg-[var(--surface-subtle-dark)] hover:text-white'
            }`}
          >
            Home
          </button>

          <button
            type="button"
            onClick={() => {
              if (onScrollToGames) {
                onScrollToGames();
                setMobileMenuOpen(false);
              } else {
                handleNavClick('home');
              }
            }}
            className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
              activeView === 'product'
                ? 'bg-[var(--primary-color)]/20 text-[var(--primary-accent-light)] font-semibold'
                : 'text-slate-200 hover:bg-[var(--surface-subtle-dark)] hover:text-white'
            }`}
          >
            Games
          </button>

          <div className="my-1 border-t border-[var(--card-border-dark)]" aria-hidden="true" />

          {userMenuItems.map((item) => {
            if (item.action === 'logout') {
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onSignOut();
                  }}
                  className="w-full flex items-center gap-2.5 text-left px-3 py-2.5 mt-1 border-t border-[var(--card-border-dark)] pt-3 rounded-lg text-sm font-semibold text-rose-400 hover:bg-rose-500/15 transition-colors cursor-pointer"
                >
                  {renderMenuIcon(item.id)}
                  <span>{item.label}</span>
                </button>
              );
            }

            const targetView = item.view!;
            const isActive = activeView === targetView;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(targetView)}
                className={`w-full flex items-center justify-between gap-2 text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  item.id === 'admin'
                    ? activeView === 'admin'
                      ? 'bg-[var(--primary-color)] text-[var(--primary-on)] font-semibold'
                      : 'bg-[var(--primary-color)]/20 text-[var(--primary-accent-light)] font-semibold'
                    : isActive
                      ? 'bg-[var(--primary-color)]/20 text-[var(--primary-accent-light)] font-semibold'
                      : 'text-slate-200 hover:bg-[var(--surface-subtle-dark)] hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {renderMenuIcon(item.id)}
                  <span>{item.label}</span>
                </span>
                {item.id === 'wallet' && (
                  <span className="text-xs font-bold tabular-nums text-[var(--primary-accent-light)]">
                    {formatBdt(walletBalance)}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
}
