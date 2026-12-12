import test from 'node:test';
import assert from 'node:assert/strict';

import { diffEnv } from '../src/diff.js';
import { formatTable, formatJson, formatMerged, formatSummary } from '../src/format.js';

const map = (obj) => new Map(Object.entries(obj));

const sample = () =>
  diffEnv(
    map({ PORT: '3000', API_KEY: 'old-secret', REMOVED: 'gone' }),
    map({ PORT: '4000', API_KEY: 'new-secret', ADDED: 'yes' })
  );

test('the summary line reads added, removed, changed, unchanged', () => {
  assert.equal(
    formatSummary({ added: 3, removed: 1, changed: 2, unchanged: 18 }),
    '3 added, 1 removed, 2 changed, 18 unchanged'
  );
});

test('the table lists every key sorted alphabetically', () => {
  const table = formatTable(sample());
  const keys = table
    .split('\n')
    .filter((line) => /^(added|removed|changed|unchanged)\s/.test(line))
    .map((line) => line.split(/\s+/)[1]);
  assert.deepEqual(keys, ['ADDED', 'API_KEY', 'PORT', 'REMOVED']);
});

test('the table ends with the summary line', () => {
  const table = formatTable(sample());
  assert.match(table, /1 added, 1 removed, 2 changed, 0 unchanged$/);
});

test('the table shows a status for every key', () => {
  const table = formatTable(sample());
  assert.match(table, /^added\s+ADDED/m);
  assert.match(table, /^removed\s+REMOVED/m);
  assert.match(table, /^changed\s+PORT/m);
});

test('the table masks a secret value by default', () => {
  const table = formatTable(sample());
  assert.ok(!table.includes('old-secret'));
  assert.ok(!table.includes('new-secret'));
  assert.match(table, /\(hidden\)/);
});

test('the table reveals a secret value with showSecrets', () => {
  const table = formatTable(sample(), { showSecrets: true });
  assert.match(table, /old-secret -> new-secret/);
});

test('the table keeps an ordinary value visible', () => {
  const table = formatTable(sample());
  assert.match(table, /3000 -> 4000/);
});

test('the table escapes a newline inside a value', () => {
  const diff = diffEnv(map({ A: 'x' }), map({ A: 'one\ntwo' }));
  const table = formatTable(diff);
  assert.match(table, /one\\ntwo/);
  assert.equal(table.split('\n').filter((l) => l.startsWith('changed')).length, 1);
});

test('the json output parses and carries the summary', () => {
  const json = JSON.parse(formatJson(sample()));
  assert.deepEqual(json.summary, { added: 1, removed: 1, changed: 2, unchanged: 0 });
  assert.equal(json.differences, true);
  assert.equal(json.entries.length, 4);
});

test('the json output masks a secret value by default', () => {
  const json = JSON.parse(formatJson(sample()));
  const entry = json.entries.find((e) => e.key === 'API_KEY');
  assert.equal(entry.before, '(hidden)');
  assert.equal(entry.after, '(hidden)');
  assert.equal(entry.secret, true);
});

test('the json output reveals a secret value with showSecrets', () => {
  const json = JSON.parse(formatJson(sample(), { showSecrets: true }));
  const entry = json.entries.find((e) => e.key === 'API_KEY');
  assert.equal(entry.before, 'old-secret');
  assert.equal(entry.after, 'new-secret');
});

test('the json output includes warnings when they are given', () => {
  const json = JSON.parse(
    formatJson(sample(), { warnings: [{ source: 'a.env', line: 2, message: 'oops' }] })
  );
  assert.equal(json.warnings.length, 1);
  assert.equal(json.warnings[0].source, 'a.env');
});

test('the merged output lets the after file win', () => {
  const merged = formatMerged(sample());
  assert.match(merged, /^PORT=4000$/m);
});

test('the merged output marks a changed key', () => {
  const merged = formatMerged(sample());
  assert.match(merged, /^# changed$/m);
});

test('the merged output keeps a removed key as a commented-out line', () => {
  const merged = formatMerged(sample());
  assert.match(merged, /^# REMOVED=gone$/m);
});

test('the merged output includes added and unchanged keys plainly', () => {
  const merged = formatMerged(sample());
  assert.match(merged, /^ADDED=yes$/m);
});

test('the merged output masks secret values by default', () => {
  const merged = formatMerged(sample());
  assert.ok(!merged.includes('old-secret'));
  assert.ok(!merged.includes('new-secret'));
  assert.match(merged, /^# API_KEY="\(hidden\)" \(secret masked\)$/m);
});

test('the merged output reveals secret values with showSecrets', () => {
  const merged = formatMerged(sample(), { showSecrets: true });
  assert.match(merged, /^API_KEY=new-secret$/m);
});

test('the merged output quotes a value that needs it', () => {
  const diff = diffEnv(map({}), map({ MSG: 'hello world' }));
  const merged = formatMerged(diff);
  assert.match(merged, /^MSG="hello world"$/m);
});

test('the table shows the old value for a removed key', () => {
  const table = formatTable(sample());
  assert.match(table, /^removed\s+REMOVED\s+gone$/m);
});
