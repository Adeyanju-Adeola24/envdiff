#!/usr/bin/env node
/**
 * envdiff — compare two environment files and see exactly what changed.
 *
 * Zero dependencies. Node built-ins only.
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { parseEnv } from './parse.js';
import { diffEnv } from './diff.js';
import { formatTable, formatJson, formatMerged } from './format.js';
import { isSensitiveKey } from './secrets.js';
import { VERSION } from './version.js';

const USAGE = `envdiff ${VERSION} — compare two environment files and see exactly what changed.

Usage:
  envdiff <before> <after> [options]

Arguments:
  <before>            path to the first .env file (use "-" to read stdin)
  <after>             path to the second .env file (use "-" to read stdin)

Options:
  --format <fmt>      output format: table (default), json or dotenv
  --merged            write the merged .env result to stdout
  --show-secrets      print secret values (they are masked by default)
  --strict            treat a removed key as a failure too
  -h, --help          show this help
  -v, --version       show the version

Output:
  Every key is listed in alphabetical order with a status of added, removed,
  changed or unchanged, followed by a summary line.

Secrets:
  A key that looks sensitive (KEY, SECRET, TOKEN, PASSWORD, AUTH, DSN, ...)
  never has its value printed unless --show-secrets is given. That applies to
  the merged output too, so a masked merged file is not a deployable file.

Exit codes:
  0  no drift (nothing added, nothing changed)
  1  drift found (a key added or changed), or a removed key with --strict
  2  usage error or unreadable file
`;

class UsageError extends Error {}

export function parseArgs(argv) {
  const options = {
    before: null,
    after: null,
    format: 'table',
    merged: false,
    showSecrets: false,
    strict: false,
    help: false,
    version: false
  };

  const positionals = [];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];

    if (arg === '--') {
      positionals.push(...argv.slice(i + 1));
      break;
    }

    if (arg === '-h' || arg === '--help') {
      options.help = true;
      continue;
    }

    if (arg === '-v' || arg === '--version') {
      options.version = true;
      continue;
    }

    if (arg === '--show-secrets') {
      options.showSecrets = true;
      continue;
    }

    if (arg === '--merged') {
      options.merged = true;
      continue;
    }

    if (arg === '--strict') {
      options.strict = true;
      continue;
    }

    if (arg === '--format') {
      const value = argv[++i];
      if (!value) throw new UsageError('--format needs a value: table, json or dotenv');
      options.format = value;
      continue;
    }

    if (arg.startsWith('--format=')) {
      options.format = arg.slice('--format='.length);
      continue;
    }

    if (arg.startsWith('-') && arg !== '-') {
      throw new UsageError(`unknown option: ${arg}`);
    }

    positionals.push(arg);
  }

  if (options.format !== 'table' && options.format !== 'json' && options.format !== 'dotenv') {
    throw new UsageError(`unknown format: ${options.format} (use table, json or dotenv)`);
  }

  if (options.help || options.version) {
    options.before = positionals[0] ?? null;
    options.after = positionals[1] ?? null;
    return options;
  }

  if (positionals.length < 2) {
    throw new UsageError('two files are required: envdiff <before> <after>');
  }

  if (positionals.length > 2) {
    throw new UsageError(`too many arguments: ${positionals.slice(2).join(' ')}`);
  }

  options.before = positionals[0];
  options.after = positionals[1];

  if (options.before === '-' && options.after === '-') {
    throw new UsageError('only one side can be read from stdin');
  }

  return options;
}

export function readSource(file, stdin) {
  if (file === '-') {
    return stdin();
  }
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') throw new UsageError(`no such file: ${file}`);
    if (err.code === 'EISDIR') throw new UsageError(`not a file: ${file}`);
    throw new UsageError(`cannot read ${file}: ${err.message}`);
  }
}

export function run(argv, io = {}) {
  const stdout = io.stdout || ((text) => process.stdout.write(text));
  const stderr = io.stderr || ((text) => process.stderr.write(text));
  const stdin = io.stdin || (() => fs.readFileSync(0, 'utf8'));

  let options;
  try {
    options = parseArgs(argv);
  } catch (err) {
    if (err instanceof UsageError) {
      stderr(`envdiff: ${err.message}\n\n${USAGE}`);
      return 2;
    }
    throw err;
  }

  if (options.help) {
    stdout(USAGE);
    return 0;
  }

  if (options.version) {
    stdout(`${VERSION}\n`);
    return 0;
  }

  let beforeText;
  let afterText;
  try {
    beforeText = readSource(options.before, stdin);
    afterText = readSource(options.after, stdin);
  } catch (err) {
    if (err instanceof UsageError) {
      stderr(`envdiff: ${err.message}\n`);
      return 2;
    }
    throw err;
  }

  const before = parseEnv(beforeText, options.before);
  const after = parseEnv(afterText, options.after);
  const warnings = [...before.warnings, ...after.warnings];

  for (const warning of warnings) {
    stderr(`envdiff: warning: ${warning.source}:${warning.line}: ${warning.message}\n`);
  }

  const diff = diffEnv(before.values, after.values);

  if (options.showSecrets) {
    stderr('envdiff: warning: secret values are shown — do not share this output\n');
  }

  const merged = options.merged || options.format === 'dotenv';

  if (merged) {
    const masked = diff.entries.filter(
      (entry) => !options.showSecrets && isSensitiveKey(entry.key)
    ).length;
    if (masked > 0) {
      stderr(
        `envdiff: warning: ${masked} secret value(s) masked in the merged output — ` +
          'use --show-secrets to write real values\n'
      );
    }
    stdout(formatMerged(diff, { showSecrets: options.showSecrets }) + '\n');
  } else if (options.format === 'json') {
    stdout(
      formatJson(diff, {
        showSecrets: options.showSecrets,
        version: VERSION,
        warnings
      }) + '\n'
    );
  } else {
    stdout(formatTable(diff, { showSecrets: options.showSecrets }) + '\n');
  }

  const drifted = diff.summary.added > 0 || diff.summary.changed > 0;
  const removed = diff.summary.removed > 0;

  if (drifted) return 1;
  if (removed && options.strict) return 1;
  return 0;
}

export { USAGE };

function isDirectRun() {
  if (!process.argv[1]) return false;
  try {
    const self = fs.realpathSync(fileURLToPath(import.meta.url));
    const target = fs.realpathSync(path.resolve(process.argv[1]));
    return self === target;
  } catch {
    return false;
  }
}

if (isDirectRun()) {
  process.exitCode = run(process.argv.slice(2));
}
