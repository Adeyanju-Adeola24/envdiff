import test from 'node:test';
import assert from 'node:assert/strict';

import { diffEnv, hasDifferences } from '../src/diff.js';

const map = (obj) => new Map(Object.entries(obj));

test('an added key is marked added', () => {
  const diff = diffEnv(map({ A: '1' }), map({ A: '1', B: '2' }));
  const entry = diff.entries.find((e) => e.key === 'B');
  assert.equal(entry.status, 'added');
  assert.equal(entry.before, null);
  assert.equal(entry.after, '2');
});

test('a removed key is marked removed', () => {
  const diff = diffEnv(map({ A: '1', B: '2' }), map({ A: '1' }));
  const entry = diff.entries.find((e) => e.key === 'B');
  assert.equal(entry.status, 'removed');
  assert.equal(entry.before, '2');
  assert.equal(entry.after, null);
});

test('a key with a new value is marked changed', () => {
  const diff = diffEnv(map({ A: '1' }), map({ A: '2' }));
  assert.equal(diff.entries[0].status, 'changed');
});

test('a key with the same value is marked unchanged', () => {
  const diff = diffEnv(map({ A: '1' }), map({ A: '1' }));
  assert.equal(diff.entries[0].status, 'unchanged');
});

test('entries are sorted by key', () => {
  const diff = diffEnv(map({ Z: '1', A: '1', M: '1' }), map({ Z: '1', A: '1', M: '1' }));
  assert.deepEqual(diff.entries.map((e) => e.key), ['A', 'M', 'Z']);
});

test('the summary counts every status', () => {
  const diff = diffEnv(map({ A: '1', B: '2', C: '3' }), map({ A: '9', D: '4', C: '3' }));
  assert.deepEqual(diff.summary, { added: 1, removed: 1, changed: 1, unchanged: 1 });
});

test('an empty comparison has no differences', () => {
  const diff = diffEnv(map({}), map({}));
  assert.equal(hasDifferences(diff), false);
});

test('a removed key counts as a difference', () => {
  const diff = diffEnv(map({ A: '1' }), map({}));
  assert.equal(hasDifferences(diff), true);
});
