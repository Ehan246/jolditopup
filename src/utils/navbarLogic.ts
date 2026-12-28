import type { AppView } from '../components/Navbar';

export type AuthNavbarState = 'loading' | 'authenticated' | 'unauthenticated';

export interface NavbarLinkItem {
  id: string;
  view: AppView;
  label: string;
  scrollTarget?: 'top' | 'games';
}

export interface UserMenuActionItem {
  id: string;
  view?: AppView;
  action?: 'logout';
  label: string;
  requiresAdmin?: boolean;
}

export function resolveNavbarAuthState(
  authLoading: boolean,
  user: { uid?: string | null } | null | undefined
): AuthNavbarState {
  if (authLoading) return 'loading';
  return user ? 'authenticated' : 'unauthenticated';
}

const PUBLIC_DESKTOP_NAV_LINKS: NavbarLinkItem[] = [
  { id: 'home', view: 'home', label: 'Home', scrollTarget: 'top' },
  { id: 'games', view: 'home', label: 'Games', scrollTarget: 'games' },
];

const AUTHENTICATED_DESKTOP_NAV_LINKS: NavbarLinkItem[] = [
  { id: 'home', view: 'home', label: 'Home', scrollTarget: 'top' },
  { id: 'games', view: 'home', label: 'Games', scrollTarget: 'games' },
  { id: 'orders', view: 'orders', label: 'My Orders' },
  { id: 'wallet', view: 'wallet', label: 'Add Money' },
  { id: 'support', view: 'support', label: 'Support' },
];

export function getDesktopNavLinks(
  authState: AuthNavbarState
): NavbarLinkItem[] {
  if (authState === 'authenticated') {
    return AUTHENTICATED_DESKTOP_NAV_LINKS;
  }
  return PUBLIC_DESKTOP_NAV_LINKS;
}

export function getAuthenticatedUserMenuItems(
  isAdmin: boolean
): UserMenuActionItem[] {
  const items: UserMenuActionItem[] = [
    { id: 'profile', view: 'profile', label: 'Dashboard / My Profile' },
    { id: 'orders', view: 'orders', label: 'My Orders' },
    { id: 'wallet', view: 'wallet', label: 'Add Money (Wallet)' },
    { id: 'support', view: 'support', label: 'Support' },
  ];
  if (isAdmin) {
    items.push({
      id: 'admin',
      view: 'admin',
      label: 'Admin Panel',
      requiresAdmin: true,
    });
  }
  items.push({ id: 'logout', action: 'logout', label: 'Logout' });
  return items;
}

export function shouldShowMobileHamburger(authState: AuthNavbarState): boolean {
  return authState === 'authenticated';
}
