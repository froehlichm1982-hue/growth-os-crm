import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';
import assert from 'node:assert/strict';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const applyNative = join(root, 'scripts/apply-native-config.mjs');
const manifestPath = join(root, 'android/app/src/main/AndroidManifest.xml');
const ssoSource = readFileSync(join(root, 'www/js/mobile-sso.js'), 'utf8');
const bridgeSource = readFileSync(join(root, 'www/js/native-bridge.js'), 'utf8');
const css = readFileSync(join(root, 'www/css/native-mode.css'), 'utf8');
const html = readFileSync(join(root, 'www/index.html'), 'utf8');
const workspaceSource = readFileSync(join(root, 'www/js/native-workspace.js'), 'utf8');
const billingSource = readFileSync(join(root, 'www/js/billing-bridge.js'), 'utf8');
const prefsSource = readFileSync(join(root, 'www/js/app-preferences.js'), 'utf8');

function runApplyNative() {
  const result = spawnSync(process.execPath, [applyNative], {
    cwd: root,
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  return result;
}

function createNode(tag, elements) {
  const node = {
    tagName: String(tag).toUpperCase(),
    id: '',
    hidden: false,
    children: [],
    attrs: {},
    style: {},
    textContent: '',
    type: '',
    setAttribute(name, value) {
      this.attrs[name] = String(value);
      if (name === 'id') {
        this.id = String(value);
        elements.set(this.id, this);
      }
    },
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(this.attrs, name) ? this.attrs[name] : null;
    },
    appendChild(child) {
      child.parentElement = node;
      node.children.push(child);
      if (child.id) elements.set(child.id, child);
      return child;
    },
    addEventListener(type, handler) {
      node._listeners = node._listeners || {};
      node._listeners[type] = node._listeners[type] || [];
      node._listeners[type].push(handler);
    },
    querySelector(selector) {
      return node.querySelectorAll(selector)[0] || null;
    },
    querySelectorAll(selector) {
      const all = [];
      const walk = (current) => {
        for (const child of current.children || []) {
          all.push(child);
          walk(child);
        }
      };
      walk(node);
      if (selector.startsWith('[') && selector.endsWith(']')) {
        const attr = selector.slice(1, -1);
        return all.filter((item) => item.getAttribute(attr) === 'true' || item.attrs[attr] === 'true');
      }
      if (selector.startsWith('#')) return all.filter((item) => item.id === selector.slice(1));
      return all;
    },
  };
  if (tag === 'html' || tag === 'body' || tag === 'head') {
    node.id = tag;
  }
  return node;
}

function createDocument(lang = 'en') {
  const elements = new Map();
  const documentElement = createNode('html', elements);
  documentElement.lang = lang;
  const head = createNode('head', elements);
  const body = createNode('body', elements);
  documentElement.appendChild(head);
  documentElement.appendChild(body);
  return {
    readyState: 'complete',
    documentElement,
    head,
    body,
    createElement(tag) {
      return createNode(tag, elements);
    },
    getElementById(id) {
      return elements.get(id) || null;
    },
    addEventListener() {},
    querySelector(selector) {
      return documentElement.querySelector(selector) || body.querySelector(selector);
    },
    querySelectorAll(selector) {
      return [...documentElement.querySelectorAll(selector), ...body.querySelectorAll(selector)];
    },
  };
}

function loadSsoWithDom(lang = 'en', extras = {}) {
  const document = extras.document || createDocument(lang);
  const sandbox = {
    console,
    URL,
    URLSearchParams,
    Uint8Array,
    Promise,
    JSON,
    setTimeout,
    clearTimeout,
    btoa: (value) => Buffer.from(value, 'binary').toString('base64'),
    crypto: webcrypto,
    navigator: {
      userAgent: 'GrowthOSCRMNative/1.0',
      language: extras.navigatorLanguage || (lang === 'de' ? 'de-DE' : 'en-US'),
    },
    location: {
      href: 'https://crm.scalepoint-ventures.com/welcome',
      pathname: '/welcome',
    },
    document,
    Capacitor: {
      isNativePlatform: () => true,
      Plugins: {
        Browser: {
          open: extras.open || (async () => {
            throw new Error('Custom Tabs unavailable');
          }),
          close: async () => {},
        },
        App: { addListener() {} },
      },
    },
    SPVNative: extras.SPVNative,
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.runInNewContext(ssoSource, sandbox, { filename: 'mobile-sso.js' });
  return { api: sandbox.SPVMobileSso, sandbox, document };
}

test('apply-native keeps Android 11-16 Custom Tabs and https browser queries', () => {
  const original = readFileSync(manifestPath, 'utf8');
  writeFileSync(manifestPath, original.replace(/\s*<queries>[\s\S]*?<\/queries>\s*/g, '\n'));
  try {
    runApplyNative();
    const manifest = readFileSync(manifestPath, 'utf8');
    assert.match(manifest, /<queries>/);
    assert.match(manifest, /android\.support\.customtabs\.action\.CustomTabsService/);
    assert.match(
      manifest,
      /<action android:name="android\.intent\.action\.VIEW" \/>\s*<category android:name="android\.intent\.category\.BROWSABLE" \/>\s*<data android:scheme="https" \/>/,
    );
    const applySource = readFileSync(applyNative, 'utf8');
    assert.match(applySource, /ANDROID_BROWSER_QUERIES/);
    assert.match(applySource, /CustomTabsService/);
  } finally {
    writeFileSync(manifestPath, original);
    runApplyNative();
  }
});

test('rejected startMobileSso shows a visible DE/EN error banner instead of failing silently', async () => {
  assert.equal(ssoSource.includes('startMobileSso(provider, { tenant: tenantFromUrl(rawUrl) }).catch(function () {});'), false);
  assert.equal(ssoSource.includes('startMobileSso(provider, {}).catch(function () {});'), false);
  assert.equal(bridgeSource.includes('startMobileSso(hintedProvider, {}).catch(function () {});'), false);
  assert.match(css, /#spv-native-sso-error button\s*\{[^}]*min-height:\s*44px/);
  assert.match(css, /#spv-native-sso-error button\s*\{[^}]*min-width:\s*44px/);

  const english = loadSsoWithDom('en');
  await assert.rejects(() => english.api.startMobileSso('google', { allowNonNative: true }));
  const enBanner = english.document.getElementById('spv-native-sso-error');
  assert.ok(enBanner);
  assert.equal(enBanner.hidden, false);
  assert.equal(enBanner.getAttribute('role'), 'alert');
  assert.match(enBanner.children[0].textContent, /Sign-in could not start/);
  assert.equal(enBanner.children[1].textContent, 'Close');

  const german = loadSsoWithDom('de', {
    SPVNative: { loginLocale: () => 'de' },
  });
  german.api.interceptSsoNavigation('https://crm.scalepoint-ventures.com/auth/google');
  await Promise.resolve();
  await Promise.resolve();
  const deBanner = german.document.getElementById('spv-native-sso-error');
  assert.ok(deBanner);
  assert.equal(deBanner.hidden, false);
  assert.match(deBanner.children[0].textContent, /Anmeldung konnte nicht gestartet werden/);
  assert.equal(deBanner.children[1].textContent, 'Schließen');
});

test('Restore Purchases stays off the pre-login start screen', async () => {
  assert.equal(/restore purchases|käufe wiederherstellen/i.test(html), false);
  assert.match(workspaceSource, /isProfilePath\(parsed\.pathname\)/);

  const document = createDocument('en');
  const sandbox = {
    console,
    URL,
    Promise,
    navigator: { userAgent: 'GrowthOSCRMNative/1.0', language: 'en-US' },
    location: {
      href: 'https://crm.scalepoint-ventures.com/welcome',
      origin: 'https://crm.scalepoint-ventures.com',
      pathname: '/welcome',
      hostname: 'crm.scalepoint-ventures.com',
      search: '',
    },
    document,
    localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    sessionStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    history: { length: 1, pushState() {}, replaceState() {} },
    innerWidth: 390,
    setTimeout,
    clearTimeout,
    addEventListener() {},
    MutationObserver: class { observe() {} },
    Capacitor: {
      isNativePlatform: () => true,
      getPlatform: () => 'android',
      Plugins: {
        Preferences: {
          get: async () => ({ value: null }),
          set: async () => {},
          remove: async () => {},
        },
        Purchases: {
          configure: async () => {},
          getOfferings: async () => ({ current: null }),
          restorePurchases: async () => ({ ok: true }),
        },
      },
    },
    SPV_REVENUECAT_ANDROID_KEY: 'rc_public_android_test',
    __SPV_PREFS_ALLOW_NON_NATIVE: true,
    __SPV_WORKSPACE_ALLOW_NON_NATIVE: true,
    __SPV_BILLING_ALLOW_NON_NATIVE: true,
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.runInNewContext(billingSource, sandbox, { filename: 'billing-bridge.js' });
  vm.runInNewContext(prefsSource, sandbox, { filename: 'app-preferences.js' });
  vm.runInNewContext(workspaceSource, sandbox, { filename: 'native-workspace.js' });
  await sandbox.SPVBillingBridge.start();
  const panel = sandbox.SPVNativeWorkspace.renderAccountPanel();
  assert.equal(panel.visible, false);
  const account = document.getElementById('spv-native-account-panel');
  const markup = account ? String(account.innerHTML || account.getAttribute('data-spv-account-markup') || '') : '';
  assert.equal(/restore-purchases|Restore Purchases|Käufe wiederherstellen/i.test(markup), false);
});
