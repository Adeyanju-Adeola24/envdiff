/**
 * envdiff — dotenv parsing.
 *
 * Accepted shapes:
 *   KEY=value
 *   export KEY=value
 *   KEY="double quoted"
 *   KEY='single quoted'
 *   KEY=bare value
 *   KEY=bare value # trailing comment
 */

const ESCAPES = {
  n: '\n',
  t: '\t',
  r: '\r',
  b: '\b',
  f: '\f',
  v: '\v',
  '\\': '\\',
  '"': '"',
  "'": "'"
};

export function decodeDoubleQuoted(raw) {
  return raw.replace(/\\(.)/g, (_match, ch) =>
    Object.prototype.hasOwnProperty.call(ESCAPES, ch) ? ESCAPES[ch] : ch
  );
}

/**
 * Parse dotenv text.
 * Returns { values: Map<string,string>, warnings: Array<{line,source,message}> }.
 * A malformed line is a warning, never a crash.
 */
export function parseEnv(text, source) {
  const values = new Map();
  const warnings = [];

  const lines = String(text ?? '')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/);

  lines.forEach((rawLine, index) => {
    const lineNo = index + 1;
    let line = rawLine.trim();

    if (line === '' || line.startsWith('#')) return;

    if (/^export\s+/.test(line)) {
      line = line.replace(/^export\s+/, '').trim();
    }

    const eq = line.indexOf('=');
    if (eq === -1) {
      warnings.push({ line: lineNo, source, message: 'no "=" found — line ignored' });
      return;
    }

    const key = line.slice(0, eq).trim();
    if (key === '') {
      warnings.push({ line: lineNo, source, message: 'empty key — line ignored' });
      return;
    }
    if (!/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(key)) {
      warnings.push({ line: lineNo, source, message: `unusual key "${key}" — read anyway` });
    }

    let rest = line.slice(eq + 1).trim();
    let value;

    const quote = rest.charAt(0);
    if (quote === '"' || quote === "'") {
      const closing = rest.indexOf(quote, 1);
      if (closing === -1) {
        warnings.push({
          line: lineNo,
          source,
          message: 'unterminated quote — the rest of the line was used'
        });
        value = rest.slice(1);
        if (quote === '"') value = decodeDoubleQuoted(value);
      } else {
        value = rest.slice(1, closing);
        if (quote === '"') value = decodeDoubleQuoted(value);
        const trailing = rest.slice(closing + 1).trim();
        if (trailing !== '' && !trailing.startsWith('#')) {
          warnings.push({
            line: lineNo,
            source,
            message: 'unexpected text after the closing quote — ignored'
          });
        }
      }
    } else {
      const hash = rest.search(/\s#/);
      if (hash !== -1) rest = rest.slice(0, hash).trim();
      value = rest;
    }

    if (values.has(key)) {
      warnings.push({
        line: lineNo,
        source,
        message: `duplicate key "${key}" — the last value wins`
      });
    }
    values.set(key, value);
  });

  return { values, warnings };
}
