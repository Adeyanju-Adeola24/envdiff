import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.join(HERE, '..', 'src', 'cli.js');

function tmpdir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'envdiff-test-'));
}

function write(dir, name, content) {
  const file = path.join(dir, name);
  fs.writeFileSync(file, content);
  return file;
}

function run(args, options = {}) {
  return spawnSync(process.execPath, [CLI, ...args], {
    encoding: 'utf8',
    input: options.input === undefined ? '' : options.input
  });
}

test('--help prints the usage and exits 0', () => {
  const result = run(['--help']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /Usage:\n\s+envdiff <before> <after>/);
  assert.match(result.stdout, /--show-secrets/);
  assert.match(result.stdout, /--strict/);
});

test('-h is the same as --help', () => {
  const result = run(['-h']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /Usage:/);
});

test('--version prints the version and exits 0', () => {
  const result = run(['--version']);
  assert.equal(result.status, 0);
  assert.match(result.stdout.trim(), /^\d+\.\d+\.\d+$/);
});

test('no arguments is a usage error', () => {
  const result = run([]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /two files are required/);
});

test('one argument is a usage error', () => {
  const result = run(['only.env']);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /two files are required/);
});

test('an unknown option is a usage error', () => {
  const result = run(['a.env', 'b.env', '--wat']);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /unknown option/);
});

test('an unknown format is a usage error', () => {
  const result = run(['a.env', 'b.env', '--format', 'yaml']);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /unknown format/);
});

test('a missing file is a usage error', () => {
  const result = run(['/definitely/not/here.env', '/also/not/here.env']);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /no such file/);
});

test('identical files exit 0', () => {
  const dir = tmpdir();
  const a = write(dir, 'a.env', 'PORT=3000\nNAME=x\n');
  const b = write(dir, 'b.env', 'PORT=3000\nNAME=x\n');
  const result = run([a, b]);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /0 added, 0 removed, 0 changed, 2 unchanged/);
});

test('a changed key exits 1', () => {
  const dir = tmpdir();
  const a = write(dir, 'a.env', 'PORT=3000\n');
  const b = write(dir, 'b.env', 'PORT=4000\n');
  const result = run([a, b]);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /0 added, 0 removed, 1 changed, 0 unchanged/);
});

test('an added key exits 1', () => {
  const dir = tmpdir();
  const a = write(dir, 'a.env', 'PORT=3000\n');
  const b = write(dir, 'b.env', 'PORT=3000\nNEW=1\n');
  const result = run([a, b]);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /1 added, 0 removed, 0 changed, 1 unchanged/);
});

test('a removed key alone does not fail the default check', () => {
  const dir = tmpdir();
  const a = write(dir, 'a.env', 'PORT=3000\nOLD=1\n');
  const b = write(dir, 'b.env', 'PORT=3000\n');
  const result = run([a, b]);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /0 added, 1 removed, 0 changed, 1 unchanged/);
});

test('a removed key fails with --strict', () => {
  const dir = tmpdir();
  const a = write(dir, 'a.env', 'PORT=3000\nOLD=1\n');
  const b = write(dir, 'b.env', 'PORT=3000\n');
  const result = run([a, b, '--strict']);
  assert.equal(result.status, 1);
});

test('the table hides secret values', () => {
  const dir = tmpdir();
  const a = write(dir, 'a.env', 'API_KEY=old-secret\n');
  const b = write(dir, 'b.env', 'API_KEY=new-secret\n');
  const result = run([a, b]);
  assert.ok(!result.stdout.includes('old-secret'));
  assert.ok(!result.stdout.includes('new-secret'));
});

test('--show-secrets reveals the values and warns first', () => {
  const dir = tmpdir();
  const a = write(dir, 'a.env', 'API_KEY=old-secret\n');
  const b = write(dir, 'b.env', 'API_KEY=new-secret\n');
  const result = run([a, b, '--show-secrets']);
  assert.match(result.stdout, /old-secret -> new-secret/);
  assert.match(result.stderr, /secret values are shown/);
});

test('--format json prints valid json', () => {
  const dir = tmpdir();
  const a = write(dir, 'a.env', 'PORT=3000\n');
  const b = write(dir, 'b.env', 'PORT=4000\n');
  const result = run([a, b, '--format', 'json']);
  const json = JSON.parse(result.stdout);
  assert.equal(json.summary.changed, 1);
  assert.equal(json.entries[0].key, 'PORT');
});

test('--format=json works as well', () => {
  const dir = tmpdir();
  const a = write(dir, 'a.env', 'PORT=3000\n');
  const b = write(dir, 'b.env', 'PORT=4000\n');
  const result = run([a, b, '--format=json']);
  assert.equal(JSON.parse(result.stdout).summary.changed, 1);
});

test('--merged writes the merged file with the after value', () => {
  const dir = tmpdir();
  const a = write(dir, 'a.env', 'PORT=3000\nOLD=1\n');
  const b = write(dir, 'b.env', 'PORT=4000\n');
  const result = run([a, b, '--merged']);
  assert.match(result.stdout, /^PORT=4000$/m);
  assert.match(result.stdout, /^# changed$/m);
  assert.match(result.stdout, /^# OLD=1$/m);
});

test('--format dotenv writes the merged file too', () => {
  const dir = tmpdir();
  const a = write(dir, 'a.env', 'PORT=3000\n');
  const b = write(dir, 'b.env', 'PORT=4000\n');
  const result = run([a, b, '--format', 'dotenv']);
  assert.match(result.stdout, /^PORT=4000$/m);
});

test('a parse warning goes to stderr and does not crash', () => {
  const dir = tmpdir();
  const a = write(dir, 'a.env', 'GARBAGE_LINE\nPORT=3000\n');
  const b = write(dir, 'b.env', 'PORT=3000\n');
  const result = run([a, b]);
  assert.equal(result.status, 0);
  assert.match(result.stderr, /warning/);
  assert.match(result.stdout, /PORT/);
});

test('the after file can be read from stdin', () => {
  const dir = tmpdir();
  const a = write(dir, 'a.env', 'PORT=3000\n');
  const result = run([a, '-'], { input: 'PORT=4000\n' });
  assert.equal(result.status, 1);
  assert.match(result.stdout, /3000 -> 4000/);
});

test('the before file can be read from stdin', () => {
  const dir = tmpdir();
  const b = write(dir, 'b.env', 'PORT=4000\n');
  const result = run(['-', b], { input: 'PORT=3000\n' });
  assert.equal(result.status, 1);
  assert.match(result.stdout, /3000 -> 4000/);
});

test('both sides cannot be stdin', () => {
  const result = run(['-', '-'], { input: 'A=1\n' });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /only one side/);
});
