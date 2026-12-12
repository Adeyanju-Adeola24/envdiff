import test from 'node:test';
import assert from 'node:assert/strict';

import { isSensitiveKey, SENSITIVE_MARKERS } from '../src/secrets.js';

test('detects a sensitive key for every marker', () => {
  for (const marker of SENSITIVE_MARKERS) {
    assert.equal(isSensitiveKey(`MY_${marker}_VALUE`), true, marker);
  }
});

test('detects a sensitive key regardless of case', () => {
  assert.equal(isSensitiveKey('api_token'), true);
  assert.equal(isSensitiveKey('Password'), true);
});

test('does not flag an ordinary key', () => {
  assert.equal(isSensitiveKey('PORT'), false);
  assert.equal(isSensitiveKey('NODE_ENV'), false);
  assert.equal(isSensitiveKey('LOG_LEVEL'), false);
});

test('flags a key that merely contains a marker', () => {
  assert.equal(isSensitiveKey('DATABASE_URL'), false);
  assert.equal(isSensitiveKey('JWT_SECRET'), true);
});
