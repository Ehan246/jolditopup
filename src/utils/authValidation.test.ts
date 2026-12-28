import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mapFirebaseAuthError,
  validateLoginForm,
  validateRegisterForm,
  validateResetEmail,
} from './authValidation';

test('validateLoginForm validates email and password length', () => {
  assert.equal(validateLoginForm('', '123456').valid, false);
  assert.equal(validateLoginForm('bad-email', '123456').valid, false);
  assert.equal(validateLoginForm('user@example.com', '123').valid, false);
  assert.equal(validateLoginForm('user@example.com', 'secret123').valid, true);
});

test('validateRegisterForm enforces name, email, password, and match', () => {
  assert.equal(
    validateRegisterForm('A', 'user@example.com', 'secret123', 'secret123').valid,
    false
  );
  assert.equal(
    validateRegisterForm('Rehan Ahmed', 'user@example.com', '12345', '12345').valid,
    false
  );
  assert.equal(
    validateRegisterForm('Rehan Ahmed', 'user@example.com', 'secret123', 'different').valid,
    false
  );
  assert.equal(
    validateRegisterForm('Rehan Ahmed', 'user@example.com', 'secret123', 'secret123').valid,
    true
  );
});

test('validateResetEmail checks valid email format', () => {
  assert.equal(validateResetEmail('').valid, false);
  assert.equal(validateResetEmail('notanemail').valid, false);
  assert.equal(validateResetEmail('player@jolditopup.com').valid, true);
});

test('mapFirebaseAuthError translates Firebase auth error codes cleanly', () => {
  assert.match(
    mapFirebaseAuthError({ code: 'auth/email-already-in-use' }),
    /already exists/i
  );
  assert.match(
    mapFirebaseAuthError({ code: 'auth/invalid-credential' }),
    /Invalid email or password/i
  );
  assert.match(
    mapFirebaseAuthError({ code: 'auth/operation-not-allowed' }),
    /Email\/Password sign-in is not enabled/i
  );
});
