/**
 * envdiff — secret detection.
 *
 * A key is treated as sensitive when its name contains any of these markers.
 * The value of a sensitive key is never printed unless --show-secrets is used.
 */

export const SENSITIVE_MARKERS = [
  'KEY',
  'SECRET',
  'TOKEN',
  'PASSWORD',
  'PASSWD',
  'PWD',
  'CREDENTIAL',
  'PRIVATE',
  'AUTH',
  'SALT',
  'CERT',
  'SIGNATURE',
  'APIKEY',
  'ACCESS',
  'DSN'
];

export const MASK = '(hidden)';

export function isSensitiveKey(key) {
  const upper = String(key ?? '').toUpperCase();
  return SENSITIVE_MARKERS.some((marker) => upper.includes(marker));
}
