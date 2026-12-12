import test from 'node:test';
import assert from 'node:assert/strict';

import { parseEnv, decodeDoubleQuoted } from '../src/parse.js';

test('parses a simple KEY=value line', () => {
  const { values, warnings } = parseEnv('PORT=3000\n', 'a.env');
  assert.equal(values.get('PORT'), '3000');
  assert.equal(warnings.length, 0);
});

test('accepts an export prefix', () => {
  const { values } = parseEnv('export PORT=3000\n', 'a.env');
  assert.equal(values.get('PORT'), '3000');
});

test('strips single quotes', () => {
  const { values } = parseEnv("NAME='Adeyanju'\n", 'a.env');
  assert.equal(values.get('NAME'), 'Adeyanju');
});

test('strips double quotes', () => {
  const { values } = parseEnv('NAME="Adeyanju"\n', 'a.env');
  assert.equal(values.get('NAME'), 'Adeyanju');
});

test('decodes escapes inside double quotes only', () => {
  const { values } = parseEnv('A="one\\ntwo"\nB=\'one\\ntwo\'\n', 'a.env');
  assert.equal(values.get('A'), 'one\ntwo');
  assert.equal(values.get('B'), 'one\\ntwo');
});

test('decodes a double backslash inside double quotes', () => {
  const { values } = parseEnv('PATH_LIKE="C:\\\\temp"\n', 'a.env');
  assert.equal(values.get('PATH_LIKE'), 'C:\\temp');
});

test('trims whitespace around the key, the equals and the value', () => {
  const { values } = parseEnv('   PORT   =   3000   \n', 'a.env');
  assert.equal(values.get('PORT'), '3000');
});

test('ignores blank lines and comments', () => {
  const { values, warnings } = parseEnv('\n# a comment\n\nPORT=3000\n', 'a.env');
  assert.equal(values.size, 1);
  assert.equal(warnings.length, 0);
});

test('strips an inline comment after a bare value', () => {
  const { values } = parseEnv('PORT=3000 # the port\n', 'a.env');
  assert.equal(values.get('PORT'), '3000');
});

test('keeps a hash that is part of the value', () => {
  const { values } = parseEnv('COLOR=#ff5c35\n', 'a.env');
  assert.equal(values.get('COLOR'), '#ff5c35');
});

test('keeps a quoted value that contains a hash', () => {
  const { values } = parseEnv('COLOR="#ff5c35"\n', 'a.env');
  assert.equal(values.get('COLOR'), '#ff5c35');
});

test('allows an empty value', () => {
  const { values } = parseEnv('EMPTY=\n', 'a.env');
  assert.equal(values.get('EMPTY'), '');
});

test('reports a line without an equals sign as a warning, not a crash', () => {
  const { values, warnings } = parseEnv('JUST_A_WORD\nPORT=3000\n', 'a.env');
  assert.equal(values.size, 1);
  assert.equal(values.get('PORT'), '3000');
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0].line, 1);
  assert.match(warnings[0].message, /no "=" found/);
});

test('reports an empty key as a warning', () => {
  const { values, warnings } = parseEnv('=orphan\n', 'a.env');
  assert.equal(values.size, 0);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0].message, /empty key/);
});

test('warns about an unusual key but still reads it', () => {
  const { values, warnings } = parseEnv('MY KEY=1\n', 'a.env');
  assert.equal(values.get('MY KEY'), '1');
  assert.equal(warnings.length, 1);
  assert.match(warnings[0].message, /unusual key/);
});

test('the last value wins for a duplicate key and a warning is raised', () => {
  const { values, warnings } = parseEnv('PORT=1\nPORT=2\n', 'a.env');
  assert.equal(values.get('PORT'), '2');
  assert.equal(warnings.length, 1);
  assert.match(warnings[0].message, /duplicate key/);
});

test('handles CRLF line endings', () => {
  const { values, warnings } = parseEnv('PORT=3000\r\nNAME=x\r\n', 'a.env');
  assert.equal(values.get('PORT'), '3000');
  assert.equal(values.get('NAME'), 'x');
  assert.equal(warnings.length, 0);
});

test('strips a byte order mark', () => {
  const { values } = parseEnv('\uFEFFPORT=3000\n', 'a.env');
  assert.equal(values.get('PORT'), '3000');
});

test('keeps a trailing comment after a quoted value', () => {
  const { values, warnings } = parseEnv('NAME="x" # note\n', 'a.env');
  assert.equal(values.get('NAME'), 'x');
  assert.equal(warnings.length, 0);
});

test('warns about text after a closing quote', () => {
  const { values, warnings } = parseEnv('NAME="x" oops\n', 'a.env');
  assert.equal(values.get('NAME'), 'x');
  assert.equal(warnings.length, 1);
  assert.match(warnings[0].message, /unexpected text/);
});

test('an unterminated quote is a warning, not a crash', () => {
  const { values, warnings } = parseEnv('NAME="x\n', 'a.env');
  assert.equal(values.get('NAME'), 'x');
  assert.equal(warnings.length, 1);
  assert.match(warnings[0].message, /unterminated quote/);
});

test('decodeDoubleQuoted leaves unknown escapes alone', () => {
  assert.equal(decodeDoubleQuoted('a\\qb'), 'aqb');
});
