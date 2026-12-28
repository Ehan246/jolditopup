import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AdminUsersSection } from '../components/admin/AdminUsersSection';
import { filterAdminUsers } from './adminLogic';
import {
  buildExistingUserProfileSyncPatch,
  buildNewUserProfileFields,
  decodeJwtEmail,
  extractUserEmailsFromRecords,
  formatAdminUserDisplayEmail,
  getDisplaySignInMethod,
  getUserAvatarInitials,
  isSafeAvatarUrl,
  resolveFirebaseUserEmail,
  resolveSignInMethod,
} from './userProfileSync';

test('resolveFirebaseUserEmail prefers user.email, explicitEmail, currentUserEmail, then providerData email', () => {
  assert.equal(
    resolveFirebaseUserEmail({
      email: 'hasib.real@gmail.com',
      providerData: [{ email: 'fallback@gmail.com' }],
    }),
    'hasib.real@gmail.com'
  );

  assert.equal(
    resolveFirebaseUserEmail(
      {
        email: null,
        providerData: [{ email: 'provider@gmail.com' }],
      },
      'current.user@gmail.com',
      'oauth.profile@gmail.com'
    ),
    'oauth.profile@gmail.com'
  );

  assert.equal(
    resolveFirebaseUserEmail({
      email: null,
      providerData: [{ email: 'ehan.google@gmail.com' }],
    }),
    'ehan.google@gmail.com'
  );

  assert.equal(
    resolveFirebaseUserEmail({
      email: null,
      providerData: [],
    }),
    ''
  );
});

test('decodeJwtEmail extracts valid email from Google OAuth idToken JWT safely', () => {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({ sub: '123', email: 'google.jwt@gmail.com' })
  ).toString('base64url');
  assert.equal(decodeJwtEmail(`${header}.${payload}.sig`), 'google.jwt@gmail.com');
  assert.equal(decodeJwtEmail('invalid-token'), '');
  assert.equal(decodeJwtEmail(null), '');
});

test('extractUserEmailsFromRecords recovers emails across orders, deposits, tickets, and refunds', () => {
  const recovered = extractUserEmailsFromRecords(
    [
      { userId: 'u_order_billing', billingEmail: 'billing.buyer@gmail.com' },
      { userId: 'u_order_user', userEmail: 'user.buyer@gmail.com' },
    ],
    [{ userId: 'u_deposit', userEmail: 'depositor@gmail.com' }],
    [{ userId: 'u_ticket', userEmail: 'support.user@gmail.com' }],
    [{ userId: 'u_refund', userEmail: 'refund.user@gmail.com' }]
  );

  assert.deepEqual(recovered, {
    u_order_billing: 'billing.buyer@gmail.com',
    u_order_user: 'user.buyer@gmail.com',
    u_deposit: 'depositor@gmail.com',
    u_ticket: 'support.user@gmail.com',
    u_refund: 'refund.user@gmail.com',
  });
});

test('buildNewUserProfileFields saves explicitEmail or real email and defaults Google displayName to Google User', () => {
  const newGoogleUser = buildNewUserProfileFields(
    {
      uid: 'uid_hasib_1',
      email: null,
      displayName: null,
      photoURL: null,
      providerData: [],
    },
    {
      defaultDisplayName: 'Google User',
      explicitEmail: 'hasib.oauth@gmail.com',
      explicitPhotoURL: 'https://lh3.googleusercontent.com/hasib.jpg',
    }
  );

  assert.deepEqual(newGoogleUser, {
    uid: 'uid_hasib_1',
    email: 'hasib.oauth@gmail.com',
    displayName: 'Google User',
    photoURL: 'https://lh3.googleusercontent.com/hasib.jpg',
    walletBalance: 0,
  });
});

test('buildExistingUserProfileSyncPatch updates empty or legacy email on next login while preserving walletBalance', () => {
  const stalePlaceholder = ['user', 'jolditopup.com'].join('@');

  const repairedFromOAuth = buildExistingUserProfileSyncPatch(
    {
      uid: 'uid_ehan',
      displayName: 'Ehan Ahmed',
      email: '',
      photoURL: '',
      walletBalance: 750,
    },
    {
      uid: 'uid_ehan',
      email: null,
      displayName: 'Ehan Ahmed',
      photoURL: '',
    },
    {
      preferAuthProfile: true,
      defaultDisplayName: 'Google User',
      explicitEmail: 'ehan.ahmed@gmail.com',
      explicitPhotoURL: 'https://lh3.googleusercontent.com/ehan.png',
    }
  );

  assert.equal(repairedFromOAuth.hasChanges, true);
  assert.deepEqual(repairedFromOAuth.patch, {
    email: 'ehan.ahmed@gmail.com',
    photoURL: 'https://lh3.googleusercontent.com/ehan.png',
  });
  assert.equal(repairedFromOAuth.merged.walletBalance, 750);

  const clearedLegacy = buildExistingUserProfileSyncPatch(
    {
      uid: 'uid_hasib',
      displayName: 'Hasib',
      email: stalePlaceholder,
      photoURL: '',
      walletBalance: 300,
    },
    {
      uid: 'uid_hasib',
      email: null,
      displayName: 'Hasib',
      photoURL: '',
    },
    { preferAuthProfile: true, defaultDisplayName: 'Google User' }
  );

  assert.equal(clearedLegacy.hasChanges, true);
  assert.equal(clearedLegacy.patch.email, '');
  assert.equal(clearedLegacy.merged.walletBalance, 300);
});

test('AdminUsersSection displays recovered emails, "No Email (Google)" when unrecoverable, hides fake emails, and counts recoverable users', () => {
  const stalePlaceholder = ['user', 'jolditopup.com'].join('@');
  assert.equal(formatAdminUserDisplayEmail(''), 'No Email (Google)');
  assert.equal(
    formatAdminUserDisplayEmail('', 'recovered.customer@gmail.com'),
    'recovered.customer@gmail.com'
  );
  assert.equal(formatAdminUserDisplayEmail(stalePlaceholder), 'No Email (Google)');

  const users = [
    {
      uid: 'u_recoverable',
      displayName: 'Customer One',
      email: '',
      phone: '',
      defaultFreeFireUid: '',
      defaultPubgUid: '',
      role: 'user' as const,
      isBanned: false,
      walletBalance: 0,
    },
    {
      uid: 'u_legacy',
      displayName: 'Legacy Google User',
      email: stalePlaceholder,
      phone: '',
      defaultFreeFireUid: '',
      defaultPubgUid: '',
      role: 'user' as const,
      isBanned: false,
      walletBalance: 50,
    },
    {
      uid: 'u_real',
      displayName: 'Ehan Ahmed',
      email: 'ehan.real@gmail.com',
      phone: '',
      defaultFreeFireUid: '',
      defaultPubgUid: '',
      role: 'user' as const,
      isBanned: false,
      walletBalance: 150,
    },
  ];

  assert.equal(filterAdminUsers(users, 'no email').length, 2);

  const html = renderToStaticMarkup(
    React.createElement(AdminUsersSection, {
      currentAdminUid: 'admin_uid',
      users,
      recoveredEmailsByUid: { u_recoverable: 'recovered.customer@gmail.com' },
      onAdjustWallet: async () => {},
      onToggleBan: async () => {},
      onFixGoogleEmails: async () => 2,
    })
  );

  assert.match(html, /recovered\.customer@gmail\.com/);
  assert.match(html, /No Email \(Google\)/);
  assert.match(html, /Fix Google Emails \(2\)/);
  assert.match(html, /ehan\.real@gmail\.com/);
  assert.equal(html.includes(stalePlaceholder), false);
});

test('entire repository has zero literal occurrences of the removed fake fallback email', () => {
  const repoRoot = process.cwd();
  const legacyPlaceholder = ['user', 'jolditopup.com'].join('@');
  const matches: string[] = [];

  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (
        entry.name === 'node_modules' ||
        entry.name === 'dist' ||
        entry.name === '.git' ||
        entry.name.startsWith('.')
      ) {
        continue;
      }
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile() && /\.(ts|tsx|rules|json|html)$/.test(entry.name)) {
        const content = fs.readFileSync(fullPath, 'utf8');
        if (content.includes(legacyPlaceholder)) {
          matches.push(path.relative(repoRoot, fullPath));
        }
      }
    }
  };

  walk(repoRoot);
  assert.deepEqual(matches, []);
});

test('resolveSignInMethod, getDisplaySignInMethod, and avatar helpers handle explicit, providerData, and legacy users', () => {
  assert.equal(
    resolveSignInMethod({ providerData: [{ providerId: 'google.com' }] }),
    'google'
  );
  assert.equal(
    resolveSignInMethod({ providerData: [{ providerId: 'password' }] }),
    'password'
  );
  assert.equal(
    resolveSignInMethod({ providerData: [] }, 'google'),
    'google'
  );
  assert.equal(resolveSignInMethod({ providerData: [] }), undefined);

  assert.deepEqual(
    getDisplaySignInMethod({
      email: 'a@gmail.com',
      signInMethod: 'google',
    }),
    { method: 'google', inferred: false }
  );
  assert.deepEqual(
    getDisplaySignInMethod({
      email: 'b@example.com',
      signInMethod: 'password',
    }),
    { method: 'password', inferred: false }
  );
  assert.deepEqual(
    getDisplaySignInMethod({
      email: '',
      photoURL: 'https://lh3.googleusercontent.com/a/avatar123',
    }),
    { method: 'google', inferred: true }
  );
  assert.deepEqual(
    getDisplaySignInMethod({
      email: 'legacy@gmail.com',
    }),
    { method: 'unknown', inferred: false }
  );

  assert.equal(isSafeAvatarUrl('https://lh3.googleusercontent.com/pic.jpg'), true);
  assert.equal(isSafeAvatarUrl('javascript:alert(1)'), false);
  assert.equal(isSafeAvatarUrl(''), false);
  assert.equal(getUserAvatarInitials('Ehan Ahmed'), 'EA');
  assert.equal(getUserAvatarInitials('Hasib'), 'HA');
  assert.equal(getUserAvatarInitials(''), 'U');
});

test('new and existing user sync save and backfill signInMethod without overwriting an existing one', () => {
  const newPasswordUser = buildNewUserProfileFields({
    uid: 'uid_pw_1',
    email: 'manual@example.com',
    displayName: 'Manual User',
    providerData: [{ providerId: 'password', email: 'manual@example.com' }],
  });
  assert.equal(newPasswordUser.signInMethod, 'password');

  const backfilledGoogle = buildExistingUserProfileSyncPatch(
    {
      uid: 'uid_old_google',
      displayName: 'Old Google',
      email: 'old@gmail.com',
      photoURL: '',
      walletBalance: 100,
    },
    {
      uid: 'uid_old_google',
      email: 'old@gmail.com',
      displayName: 'Old Google',
      providerData: [{ providerId: 'google.com', email: 'old@gmail.com' }],
    }
  );
  assert.equal(backfilledGoogle.hasChanges, true);
  assert.equal(backfilledGoogle.patch.signInMethod, 'google');
  assert.equal(backfilledGoogle.merged.signInMethod, 'google');

  const preservedExisting = buildExistingUserProfileSyncPatch(
    {
      uid: 'uid_locked',
      displayName: 'Locked Method',
      email: 'locked@example.com',
      signInMethod: 'password',
      walletBalance: 25,
    },
    {
      uid: 'uid_locked',
      email: 'locked@example.com',
      displayName: 'Locked Method',
      providerData: [{ providerId: 'google.com' }],
    }
  );
  assert.equal(preservedExisting.patch.signInMethod, undefined);
  assert.equal(preservedExisting.merged.signInMethod, 'password');
});

test('AdminUsersSection renders Sign-In Method column, Google/Email/Unknown badges, and user photoURL avatar', () => {
  const html = renderToStaticMarkup(
    React.createElement(AdminUsersSection, {
      currentAdminUid: 'admin_uid',
      users: [
        {
          uid: 'u_google',
          displayName: 'Google Gamer',
          email: 'gg@gmail.com',
          photoURL: 'https://lh3.googleusercontent.com/gg-avatar.jpg',
          signInMethod: 'google',
          phone: '',
          defaultFreeFireUid: '',
          defaultPubgUid: '',
          role: 'user',
          isBanned: false,
          walletBalance: 100,
        },
        {
          uid: 'u_email',
          displayName: 'Email Gamer',
          email: 'manual@example.com',
          signInMethod: 'password',
          phone: '',
          defaultFreeFireUid: '',
          defaultPubgUid: '',
          role: 'user',
          isBanned: false,
          walletBalance: 50,
        },
        {
          uid: 'u_unknown',
          displayName: 'Legacy User',
          email: 'legacy@example.com',
          phone: '',
          defaultFreeFireUid: '',
          defaultPubgUid: '',
          role: 'user',
          isBanned: false,
          walletBalance: 0,
        },
      ],
      onAdjustWallet: async () => {},
      onToggleBan: async () => {},
    })
  );

  assert.match(html, /Sign-In Method/);
  assert.match(html, />Google</);
  assert.match(html, />Email</);
  assert.match(html, />Unknown</);
  assert.match(html, /src="https:\/\/lh3\.googleusercontent\.com\/gg-avatar\.jpg"/);
  assert.match(html, /referrerPolicy="no-referrer"/i);
  assert.match(html, />EG</);
});

