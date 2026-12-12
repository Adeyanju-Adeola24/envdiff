/**
 * envdiff — output formats.
 *
 * Three formats:
 *   table   — human readable, one row per key, sorted by key
 *   json    — machine readable, for a CI job
 *   dotenv  — the merged file (same as --merged)
 *
 * A value belonging to a sensitive key is never printed unless showSecrets is
 * true, in every format.
 */

import { isSensitiveKey, MASK } from './secrets.js';

const MAX_VALUE_WIDTH = 58;

export function formatSummary(summary) {
  return `${summary.added} added, ${summary.removed} removed, ${summary.changed} changed, ${summary.unchanged} unchanged`;
}

function visibleValue(value, key, showSecrets) {
  if (value === null || value === undefined) return null;
  if (!showSecrets && isSensitiveKey(key)) return MASK;
  return value;
}

function truncate(value) {
  const text = String(value)
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n')
    .replace(/\t/g, ' ');
  if (text.length <= MAX_VALUE_WIDTH) return text;
  return text.slice(0, MAX_VALUE_WIDTH - 3) + '...';
}

function displayValue(entry, showSecrets) {
  const before = visibleValue(entry.before, entry.key, showSecrets);
  const after = visibleValue(entry.after, entry.key, showSecrets);

  if (entry.status === 'removed') return before;
  if (entry.status === 'changed') return `${before} -> ${after}`;
  return after;
}

export function formatTable(diff, options = {}) {
  const showSecrets = Boolean(options.showSecrets);
  const lines = [];

  const header = ['STATUS', 'KEY', 'VALUE'];
  const rows = diff.entries.map((entry) => [
    entry.status,
    entry.key,
    truncate(displayValue(entry, showSecrets))
  ]);

  const widths = header.map((cell, column) =>
    rows.reduce((max, row) => Math.max(max, row[column].length), cell.length)
  );

  const render = (cells) =>
    cells
      .map((cell, column) => (column === cells.length - 1 ? cell : cell.padEnd(widths[column])))
      .join('  ')
      .replace(/\s+$/, '');

  lines.push(render(header));
  lines.push(widths.map((width) => '-'.repeat(width)).join('  '));

  for (const row of rows) lines.push(render(row));

  lines.push('');
  lines.push(formatSummary(diff.summary));

  return lines.join('\n');
}

export function formatJson(diff, options = {}) {
  const showSecrets = Boolean(options.showSecrets);

  const payload = {
    tool: 'envdiff',
    version: options.version || '1.0.0',
    summary: diff.summary,
    differences: diff.summary.added + diff.summary.changed + diff.summary.removed > 0,
    entries: diff.entries.map((entry) => ({
      key: entry.key,
      status: entry.status,
      secret: isSensitiveKey(entry.key),
      before: visibleValue(entry.before, entry.key, showSecrets),
      after: visibleValue(entry.after, entry.key, showSecrets)
    }))
  };

  if (options.warnings && options.warnings.length) {
    payload.warnings = options.warnings.map((warning) => ({
      source: warning.source,
      line: warning.line,
      message: warning.message
    }));
  }

  return JSON.stringify(payload, null, 2);
}

function quoteIfNeeded(value) {
  const text = String(value);
  if (text === '') return '';
  if (/^[A-Za-z0-9_./:@%+=-]+$/.test(text)) return text;
  const escaped = text
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t');
  return `"${escaped}"`;
}

/**
 * The merged file: the after value wins, a changed key gets a "# changed"
 * comment above it, and a removed key is kept as a commented-out line.
 *
 * A secret value is never written into the merged file unless showSecrets is
 * true. A masked secret is kept as a commented-out line so the file can never
 * be mistaken for a deployable one by accident.
 */
export function formatMerged(diff, options = {}) {
  const showSecrets = Boolean(options.showSecrets);
  const lines = ['# merged by envdiff — the after file wins'];

  for (const entry of diff.entries) {
    if (entry.status === 'removed') {
      const before = visibleValue(entry.before, entry.key, showSecrets);
      lines.push(`# ${entry.key}=${quoteIfNeeded(before === null ? '' : before)}`);
      continue;
    }

    if (entry.status === 'changed') {
      lines.push(`# changed`);
    }

    const after = visibleValue(entry.after, entry.key, showSecrets);

    if (!showSecrets && isSensitiveKey(entry.key)) {
      lines.push(`# ${entry.key}=${quoteIfNeeded(after === null ? '' : after)} (secret masked)`);
      continue;
    }

    lines.push(`${entry.key}=${quoteIfNeeded(after === null ? '' : after)}`);
  }

  return lines.join('\n');
}
