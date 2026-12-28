import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { User } from 'firebase/auth';
import { Navbar } from '../components/Navbar';
import {
  getAuthenticatedUserMenuItems,
  getDesktopNavLinks,
  resolveNavbarAuthState,
  shouldShowMobileHamburger,
} from './navbarLogic';

const mockUser = {
  uid: 'user-123',
  displayName: 'Rehan Ahmed',
  email: 'rehan@example.com',
} as unknown as User;

test('resolveNavbarAuthState returns loading, unauthenticated, and authenticated', () => {
  assert.equal(resolveNavbarAuthState(true, null), 'loading');
  assert.equal(resolveNavbarAuthState(true, mockUser), 'loading');
  assert.equal(resolveNavbarAuthState(false, null), 'unauthenticated');
  assert.equal(resolveNavbarAuthState(false, mockUser), 'authenticated');
});

test('getDesktopNavLinks excludes private dashboard links when unauthenticated or loading', () => {
  for (const state of ['loading', 'unauthenticated'] as const) {
    const labels = getDesktopNavLinks(state).map((item) => item.label);
    assert.deepEqual(labels, ['Home', 'Games']);
    assert.equal(labels.includes('My Orders'), false);
    assert.equal(labels.includes('Add Money'), false);
    assert.equal(labels.includes('My Profile'), false);
    assert.equal(labels.includes('Dashboard'), false);
  }
});

test('getDesktopNavLinks includes account routes only when authenticated', () => {
  const labels = getDesktopNavLinks('authenticated').map((item) => item.label);
  assert.deepEqual(labels, [
    'Home',
    'Games',
    'My Orders',
    'Add Money',
    'Support',
  ]);
});

test('getAuthenticatedUserMenuItems returns required user actions and optional Admin Panel', () => {
  const regularItems = getAuthenticatedUserMenuItems(false).map(
    (item) => item.label
  );
  assert.deepEqual(regularItems, [
    'Dashboard / My Profile',
    'My Orders',
    'Add Money (Wallet)',
    'Support',
    'Logout',
  ]);

  const adminItems = getAuthenticatedUserMenuItems(true).map(
    (item) => item.label
  );
  assert.deepEqual(adminItems, [
    'Dashboard / My Profile',
    'My Orders',
    'Add Money (Wallet)',
    'Support',
    'Admin Panel',
    'Logout',
  ]);
});

test('shouldShowMobileHamburger is true only when authenticated', () => {
  assert.equal(shouldShowMobileHamburger('loading'), false);
  assert.equal(shouldShowMobileHamburger('unauthenticated'), false);
  assert.equal(shouldShowMobileHamburger('authenticated'), true);
});

test('Navbar SSR output when authLoading=true shows skeleton and hides Login, Register, and user links', () => {
  const html = renderToStaticMarkup(
    React.createElement(Navbar, {
      activeView: 'home',
      onNavigate: () => {},
      user: null,
      isAdmin: false,
      walletBalance: 0,
      authLoading: true,
      onSignIn: () => {},
      onSignOut: () => {},
      siteTitle: 'JoldiTopUp',
    })
  );

  assert.match(html, /data-testid="navbar-auth-skeleton"/);
  assert.match(html, /JoldiTopUp/);
  assert.match(html, /Home/);
  assert.match(html, /Games/);
  assert.doesNotMatch(html, />Login</);
  assert.doesNotMatch(html, />Register</);
  assert.doesNotMatch(html, /Add Money/);
  assert.doesNotMatch(html, /My Orders/);
  assert.doesNotMatch(html, /My Profile/);
  assert.doesNotMatch(html, /Open account navigation menu/);
});

test('Navbar SSR output when unauthenticated shows Logo, Home/Games, Login and Register only', () => {
  const html = renderToStaticMarkup(
    React.createElement(Navbar, {
      activeView: 'home',
      onNavigate: () => {},
      user: null,
      isAdmin: false,
      walletBalance: 250,
      authLoading: false,
      onSignIn: () => {},
      onSignOut: () => {},
      siteTitle: 'JoldiTopUp',
      faviconUrl: 'https://res.cloudinary.com/llejx9eu/image/upload/c_fill,w_32,h_32/v1/fav.png',
    })
  );

  assert.match(html, /JoldiTopUp/);
  assert.match(html, /c_fill,w_32,h_32/);
  assert.match(html, />Home</);
  assert.match(html, />Games</);
  assert.match(html, />Login</);
  assert.match(html, />Register</);
  assert.doesNotMatch(html, /Add Money/);
  assert.doesNotMatch(html, /My Orders/);
  assert.doesNotMatch(html, /My Profile/);
  assert.doesNotMatch(html, /Dashboard/);
  assert.doesNotMatch(html, /Open account navigation menu/);
  assert.doesNotMatch(html, /250/);
});

test('Navbar SSR output when authenticated hides Login/Register, displays wallet balance, user menu, and mobile hamburger', () => {
  const html = renderToStaticMarkup(
    React.createElement(Navbar, {
      activeView: 'home',
      onNavigate: () => {},
      user: mockUser,
      isAdmin: false,
      walletBalance: 1450,
      authLoading: false,
      onSignIn: () => {},
      onSignOut: () => {},
      siteTitle: 'JoldiTopUp',
    })
  );

  assert.doesNotMatch(html, />Login</);
  assert.doesNotMatch(html, />Register</);
  assert.match(html, /1,450/);
  assert.match(html, /Rehan Ahmed/);
  assert.match(html, /aria-label="User menu"/);
  assert.match(html, /Open account navigation menu/);
});
