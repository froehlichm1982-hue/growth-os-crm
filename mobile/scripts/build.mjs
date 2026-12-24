
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const www = join(root, 'www');

const required = [
  'index.html',
  'css/shell.css',
  'js/shell.js',
  'js/mobile-sso.js',
  'js/in-app-review.js',
  'js/billing-bridge.js',
  'js/app-preferences.js',
  'js/bottom-nav.js',
  'js/native-workspace.js',
  'js/native-bridge.js',
  'css/native-mode.css',
  'assets/icon-512.png',
  'assets/logo-dark.png',
  'assets/mark.png',
];

const missing = required.filter((rel) => !existsSync(join(www, rel)));
if (missing.length) {
  console.error('mobile build failed; missing files:');
  for (const rel of missing) console.error(`  - www/${rel}`);
  process.exit(1);
}

const html = readFileSync(join(www, 'index.html'), 'utf8');
if (!html.includes('ScalePoint CRM') || !html.includes('#111E32')) {
  console.error('www/index.html is missing required branding markers');
  process.exit(1);
}

const resourcesDir = join(root, 'resources');
mkdirSync(resourcesDir, { recursive: true });
for (const name of ['icon.png', 'splash.png', 'icon-foreground.png', 'icon-background.png']) {
  if (!existsSync(join(resourcesDir, name))) {
    console.error(`missing resources/${name}`);
    process.exit(1);
  }
}

function walk(dir, acc = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, acc);
    else acc.push(full);
  }
  return acc;
}

const files = walk(www);
console.log(`ScalePoint CRM mobile shell OK (${files.length} files in www/)`);
console.log(`server default: https://crm.scalepoint-ventures.com`);
