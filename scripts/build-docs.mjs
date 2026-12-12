#!/usr/bin/env node
/**
 * Regenerates the example output inside docs/index.html by actually running
 * the CLI against the example files in this repository.
 *
 *   node scripts/build-docs.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { run } from '../src/cli.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DOCS = path.join(ROOT, 'docs');
const INDEX = path.join(DOCS, 'index.html');

const esc = (value) =>
  String(value ?? '')
    .replace(/&/g, '&#38;')
    .replace(/</g, '&#60;')
    .replace(/>/g, '&#62;');

const before = path.join(ROOT, 'examples', 'prod.env.example');
const after = path.join(ROOT, 'examples', 'staging.env.example');

let output = '';
let stderr = '';

const code = run([before, after], {
  stdout: (text) => {
    output += text;
  },
  stderr: (text) => {
    stderr += text;
  }
});

if (code !== 1) {
  console.error(`unexpected exit code from the demo run: ${code}`);
  process.exit(1);
}

const source = fs.readFileSync(INDEX, 'utf8');
const start = source.indexOf('<!-- OUTPUT:START -->');
const end = source.indexOf('<!-- OUTPUT:END -->');

if (start === -1 || end === -1) {
  console.error('docs/index.html is missing the OUTPUT markers');
  process.exit(1);
}

const head = source.slice(0, start + '<!-- OUTPUT:START -->'.length);
const tail = source.slice(end);

fs.writeFileSync(INDEX, head + '\n' + esc(output) + '\n' + tail);

console.log('docs updated — real CLI output embedded in docs/index.html');
if (stderr.trim()) {
  console.log('stderr from the demo run:');
  console.log(stderr.trim());
}
