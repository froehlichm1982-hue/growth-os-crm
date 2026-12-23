
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const files = [
  'www/index.html',
  'www/js/shell.js',
  'www/js/native-bridge.js',
  'capacitor.config.ts',
];

let failed = false;
for (const rel of files) {
  const text = readFileSync(join(root, rel), 'utf8');
  if (text.includes('\t')) {
    console.error(`${rel}: tabs are not allowed`);
    failed = true;
  }
  if (rel.endsWith('.js') && text.includes('eval(')) {
    console.error(`${rel}: eval is not allowed`);
    failed = true;
  }
}

if (failed) process.exit(1);
console.log('mobile lint OK');
