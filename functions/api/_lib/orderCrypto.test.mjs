import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ENCRYPTED_DETAIL_PLACEHOLDER,
  REDACTED_CART_PLACEHOLDER,
  decryptSensitiveOrderDetails,
  encryptSensitiveOrderDetails,
  hasSensitiveOrderDetails,
  isSensitiveOrderDetailKey,
  redactOrderDetails,
} from './orderCrypto.js';

function makeRandomBase64Key(byteLen = 32) {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

test('isSensitiveOrderDetailKey detects passwords/2FA/PIN without false positives', () => {
  assert.equal(isSensitiveOrderDetailKey('Password'), true);
  assert.equal(isSensitiveOrderDetailKey('Facebook Password'), true);
  assert.equal(isSensitiveOrderDetailKey('2FA Code'), true);
  assert.equal(isSensitiveOrderDetailKey('Recovery Code'), true);
  assert.equal(isSensitiveOrderDetailKey('Backup Code'), true);
  assert.equal(isSensitiveOrderDetailKey('Account PIN'), true);
  assert.equal(isSensitiveOrderDetailKey('Login OTP'), true);
  assert.equal(isSensitiveOrderDetailKey('Passcode'), true);

  assert.equal(isSensitiveOrderDetailKey('Coupon Code'), false);
  assert.equal(isSensitiveOrderDetailKey('Referral Code'), false);
  assert.equal(isSensitiveOrderDetailKey('Country Code'), false);
  assert.equal(isSensitiveOrderDetailKey('Player UID'), false);
  assert.equal(isSensitiveOrderDetailKey('Account Email'), false);
  assert.equal(isSensitiveOrderDetailKey('Account Type'), false);
});

test('encryptSensitiveOrderDetails + decryptSensitiveOrderDetails round-trip', async () => {
  const key = makeRandomBase64Key(32);
  const input = {
    'Account Type': 'Facebook',
    Email: 'player@example.com',
    Password: 'SuperSecret!Password123',
    '2FA Code': '849201',
  };

  const encrypted = await encryptSensitiveOrderDetails({
    orderDetails: input,
    base64Key: key,
  });

  assert.ok(encrypted.encryptedPayload);
  assert.deepEqual(encrypted.sensitiveKeys.sort(), ['2FA Code', 'Password']);
  assert.equal(encrypted.maskedDetails['Account Type'], 'Facebook');
  assert.equal(encrypted.maskedDetails.Email, 'player@example.com');
  assert.equal(encrypted.maskedDetails.Password, ENCRYPTED_DETAIL_PLACEHOLDER);
  assert.equal(encrypted.maskedDetails['2FA Code'], ENCRYPTED_DETAIL_PLACEHOLDER);
  assert.equal(encrypted.encryptedPayload.includes('SuperSecret!Password123'), false);

  const decrypted = await decryptSensitiveOrderDetails({
    encryptedPayload: encrypted.encryptedPayload,
    base64Key: key,
  });

  assert.deepEqual(decrypted, {
    Password: 'SuperSecret!Password123',
    '2FA Code': '849201',
  });
});

test('encryption produces unique IVs for identical plaintext', async () => {
  const key = makeRandomBase64Key(32);
  const details = { Password: 'SamePassword123' };

  const first = await encryptSensitiveOrderDetails({ orderDetails: details, base64Key: key });
  const second = await encryptSensitiveOrderDetails({ orderDetails: details, base64Key: key });

  assert.notEqual(first.encryptedPayload, second.encryptedPayload);
});

test('decryption rejects wrong key and tampered ciphertext', async () => {
  const keyA = makeRandomBase64Key(32);
  const keyB = makeRandomBase64Key(32);
  const { encryptedPayload } = await encryptSensitiveOrderDetails({
    orderDetails: { Password: 'TopSecretPassword' },
    base64Key: keyA,
  });

  await assert.rejects(() =>
    decryptSensitiveOrderDetails({ encryptedPayload, base64Key: keyB })
  );

  const envObj = JSON.parse(atob(encryptedPayload));
  const chars = envObj.ct.split('');
  chars[0] = chars[0] === 'A' ? 'B' : 'A';
  envObj.ct = chars.join('');
  const tampered = btoa(JSON.stringify(envObj));

  await assert.rejects(() =>
    decryptSensitiveOrderDetails({ encryptedPayload: tampered, base64Key: keyA })
  );
});

test('missing or wrong-length encryption key fails closed', async () => {
  await assert.rejects(
    () =>
      encryptSensitiveOrderDetails({
        orderDetails: { Password: 'abc' },
        base64Key: '',
      }),
    /ORDER_FIELD_ENCRYPTION_KEY/
  );

  await assert.rejects(
    () =>
      encryptSensitiveOrderDetails({
        orderDetails: { Password: 'abc' },
        base64Key: makeRandomBase64Key(16),
      }),
    /32 bytes/
  );
});

test('redactOrderDetails never leaks plaintext secrets', () => {
  const raw = {
    'Account Type': 'Google',
    Email: 'user@gmail.com',
    Password: 'PlainPassword99',
  };
  assert.equal(hasSensitiveOrderDetails(raw), true);

  const { details: redacted, redactedAny } = redactOrderDetails(raw);
  assert.equal(redactedAny, true);
  assert.equal(redacted.Password, REDACTED_CART_PLACEHOLDER);
  assert.equal(redacted.Email, 'user@gmail.com');
  assert.equal(hasSensitiveOrderDetails(redacted), false);
});
