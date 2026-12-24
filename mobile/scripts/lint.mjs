
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const files = [
  'www/index.html',
  'www/js/shell.js',
  'www/js/mobile-sso.js',
  'www/js/in-app-review.js',
  'www/js/billing-bridge.js',
  'www/js/app-preferences.js',
  'www/js/bottom-nav.js',
  'www/js/native-workspace.js',
  'www/js/native-bridge.js',
  'capacitor.config.ts',
];

let failed = false;
const sso = readFileSync(join(root, 'www/js/mobile-sso.js'), 'utf8');
if (/localStorage|sessionStorage|Preferences/.test(sso)) {
  console.error('www/js/mobile-sso.js must not persist SSO secrets in web storage or Preferences');
  failed = true;
}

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
