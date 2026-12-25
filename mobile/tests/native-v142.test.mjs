import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';
import assert from 'node:assert/strict';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const applyNative = join(root, 'scripts/apply-native-config.mjs');
const ssoSource = readFileSync(join(root, 'www/js/mobile-sso.js'), 'utf8');
const bridgeSource = readFileSync(join(root, 'www/js/native-bridge.js'), 'utf8');
const workspaceSource = readFileSync(join(root, 'www/js/native-workspace.js'), 'utf8');
const billingSource = readFileSync(join(root, 'www/js/billing-bridge.js'), 'utf8');
const prefsSource = readFileSync(join(root, 'www/js/app-preferences.js'), 'utf8');
const css = readFileSync(join(root, 'www/css/native-mode.css'), 'utf8');
const html = readFileSync(join(root, 'www/index.html'), 'utf8');

function runApplyNative() {
  const result = spawnSync(process.execPath, [applyNative], {
    cwd: root,
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  return result;
}

function createStorage() {
  const data = new Map();
  return {
    data,
    getItem(key) {
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      data.set(String(key), String(value));
    },
    removeItem(key) {
      data.delete(key);
    },
  };
}

function loadSso() {
  const browserCalls = [];
  const fetchCalls = [];
  const sandbox = {
    console,
    URL,
    URLSearchParams,
    Uint8Array,
    Promise,
    JSON,
    btoa: (value) => Buffer.from(value, 'binary').toString('base64'),
    crypto: webcrypto,
    navigator: { userAgent: 'GrowthOSCRMNative/1.0' },
    location: {
      href: 'https://crm.scalepoint-ventures.com/welcome',
      assign(url) {
        this.href = url;
      },
      replace(url) {
        this.href = url;
      },
    },
    open() {
      return { closed: false };
    },
    localStorage: createStorage(),
    sessionStorage: createStorage(),
    document: undefined,
    Capacitor: {
      isNativePlatform: () => true,
      Plugins: {
        Browser: {
          open: async (opts) => {
            browserCalls.push({ type: 'open', opts });
          },
          close: async () => {
            browserCalls.push({ type: 'close' });
          },
        },
        App: { addListener() {} },
      },
    },
    fetch: async (url, init) => {
      fetchCalls.push({ url, init });
      return { ok: false, status: 404, json: async () => ({}) };
    },
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.runInNewContext(ssoSource, sandbox, { filename: 'mobile-sso.js' });
  return { api: sandbox.SPVMobileSso, native: sandbox.SPVNative, sandbox, browserCalls, fetchCalls };
}

function createDom(href, lang = 'en') {
  const elements = new Map();

  function createNode(tag) {
    const node = {
      tagName: String(tag).toUpperCase(),
      nodeType: 1,
      id: '',
      hidden: false,
      href: '',
      children: [],
      childNodes: [],
      attrs: {},
      parentElement: null,
      style: {
        display: '',
        setProperty(name, value) {
          this[name] = value;
        },
        removeProperty(name) {
          delete this[name];
        },
      },
      className: '',
      textContent: '',
      innerText: '',
      classList: {
        values: new Set(),
        add(name) {
          this.values.add(name);
        },
        remove(name) {
          this.values.delete(name);
        },
        contains(name) {
          return this.values.has(name);
        },
      },
      setAttribute(name, value) {
        this.attrs[name] = String(value);
        if (name === 'href') this.href = String(value);
        if (name === 'id') {
          this.id = String(value);
          elements.set(this.id, this);
        }
      },
      getAttribute(name) {
        return Object.prototype.hasOwnProperty.call(this.attrs, name) ? this.attrs[name] : null;
      },
      removeAttribute(name) {
        delete this.attrs[name];
      },
      appendChild(child) {
        child.parentElement = node;
        node.children.push(child);
        node.childNodes.push(child);
        if (child.id) elements.set(child.id, child);
        return child;
      },
      addEventListener() {},
      closest(selector) {
        let current = node;
        while (current) {
          if (selector.startsWith('#') && current.id === selector.slice(1)) return current;
          if (selector === '[data-spv-account]' && current.attrs?.['data-spv-account']) return current;
          current = current.parentElement;
        }
        return null;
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
        if (selector.includes(',')) {
          return selector.split(',').flatMap((part) => node.querySelectorAll(part.trim()));
        }
        if (selector === 'h1, h2, button, a, label, span, p') {
          return all.filter((item) => ['H1', 'H2', 'BUTTON', 'A', 'LABEL', 'SPAN', 'P'].includes(item.tagName));
        }
        if (selector === "a, button, [role='button']") {
          return all.filter((item) => item.tagName === 'A' || item.tagName === 'BUTTON' || item.getAttribute('role') === 'button');
        }
        if (selector.startsWith('#')) return all.filter((item) => item.id === selector.slice(1));
        if (selector === 'a') return all.filter((item) => item.tagName === 'A');
        if (selector === 'button') return all.filter((item) => item.tagName === 'BUTTON');
        return all;
      },
    };
    Object.defineProperty(node, 'innerHTML', {
      get() {
        return node._html || '';
      },
      set(value) {
        node._html = String(value);
        node.children = [];
        node.childNodes = [];
        const text = String(value).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        node.textContent = text;
        node.innerText = text;
      },
    });
    return node;
  }

  const documentElement = createNode('html');
  documentElement.lang = lang;
  const body = createNode('body');
  const document = {
    readyState: 'complete',
    documentElement,
    head: documentElement,
    body,
    cookie: '',
    getElementById(id) {
      return elements.get(id) || null;
    },
    createElement: createNode,
    querySelector(selector) {
      return document.querySelectorAll(selector)[0] || null;
    },
    querySelectorAll(selector) {
      const fromBody = body.querySelectorAll(selector);
      const fromHtml = documentElement.querySelectorAll(selector);
      return [...fromHtml, ...fromBody];
    },
    addEventListener() {},
    dispatchEvent() {
      return true;
    },
  };
  documentElement.appendChild(body);
  return {
    document,
    createNode,
    location: {
      href,
      origin: new URL(href).origin,
      pathname: new URL(href).pathname,
      hostname: new URL(href).hostname,
      search: new URL(href).search,
      replace(next) {
        this.href = String(next);
      },
    },
  };
}

function loadStack(href, lang = 'en', extras = {}) {
  const store = extras.store || new Map();
  const Preferences = {
    get: async ({ key }) => ({ value: store.has(key) ? store.get(key) : null }),
    set: async ({ key, value }) => {
      store.set(key, String(value));
    },
    remove: async ({ key }) => {
      store.delete(key);
    },
  };
  const dom = createDom(href, lang);
  const sandbox = {
    console,
    URL,
    Promise,
    CustomEvent: class {
      constructor(type, init) {
        this.type = type;
        this.detail = init && init.detail;
      }
    },
    navigator: {
      userAgent: 'GrowthOSCRMNative/1.0',
      language: lang === 'de' ? 'de-DE' : 'en-US',
      onLine: true,
    },
    location: dom.location,
    document: dom.document,
    localStorage: createStorage(),
    sessionStorage: createStorage(),
    history: { length: 1, pushState() {}, replaceState() {}, back() {} },
    innerWidth: 390,
    setTimeout,
    clearTimeout,
    addEventListener() {},
    dispatchEvent() {
      return true;
    },
    MutationObserver: class {
      observe() {}
    },
    Capacitor: {
      isNativePlatform: () => true,
      getPlatform: () => 'android',
      Plugins: {
        Preferences,
        Purchases: {
          configure: async () => {},
          getOfferings: async () => ({ current: null, all: {} }),
          getCustomerInfo: async () => ({ customerInfo: { entitlements: { active: {} } } }),
          restorePurchases: async () => ({ ok: true }),
        },
      },
    },
    SPV_REVENUECAT_ANDROID_KEY: extras.revenueCatKey || '',
    __SPV_PREFS_ALLOW_NON_NATIVE: true,
    __SPV_WORKSPACE_ALLOW_NON_NATIVE: true,
    __SPV_BILLING_ALLOW_NON_NATIVE: true,
    __SPV_ACCOUNT_KIND: extras.accountKind || 'solo',
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.runInNewContext(billingSource, sandbox, { filename: 'billing-bridge.js' });
  vm.runInNewContext(prefsSource, sandbox, { filename: 'app-preferences.js' });
  vm.runInNewContext(workspaceSource, sandbox, { filename: 'native-workspace.js' });
  vm.runInNewContext(bridgeSource, sandbox, { filename: 'native-bridge.js' });
  return { sandbox, document: dom.document, createNode: dom.createNode, store };
}

test('native Google OAuth opens the live /auth/google URL and never the missing mobile SSO APIs', async () => {
  assert.match(ssoSource, /https:\/\/app\.crm\.scalepoint-ventures\.com\/auth\/google/);
  assert.equal(ssoSource.includes('resolveGoogleBrowserUrl'), true);
  const ctx = loadSso();
  await ctx.native.startMobileSso('google', {});
  assert.equal(ctx.browserCalls.length, 1);
  assert.equal(ctx.browserCalls[0].opts.url, 'https://app.crm.scalepoint-ventures.com/auth/google');
  assert.equal(ctx.browserCalls[0].opts.url.includes('/api/auth/start'), false);
  assert.equal(ctx.fetchCalls.length, 0);

  ctx.api.resetForTests();
  ctx.browserCalls.length = 0;
  assert.equal(
    ctx.api.interceptSsoNavigation(
      'https://app.crm.scalepoint-ventures.com/auth/google?action=list-available-workspaces&billingCheckoutSessionState=abc',
    ),
    true,
  );
  await Promise.resolve();
  assert.equal(
    ctx.browserCalls[0].opts.url,
    'https://app.crm.scalepoint-ventures.com/auth/google?action=list-available-workspaces&billingCheckoutSessionState=abc',
  );

  ctx.api.resetForTests();
  ctx.browserCalls.length = 0;
  ctx.sandbox.open('/auth/google?action=list-available-workspaces', '_self');
  await Promise.resolve();
  const preserved = new URL(ctx.browserCalls[0].opts.url);
  assert.equal(preserved.origin, 'https://app.crm.scalepoint-ventures.com');
  assert.equal(preserved.pathname, '/auth/google');
  assert.equal(preserved.searchParams.get('action'), 'list-available-workspaces');
  assert.equal(ctx.browserCalls[0].opts.url.includes('/api/auth/start'), false);
  assert.equal(ctx.fetchCalls.some((call) => String(call.url).includes('/api/sso/mobile-redeem')), false);
});

test('App-Link return closes Browser and navigates the WebView to the verified URL', async () => {
  const ctx = loadSso();
  await ctx.api.startMobileSso('google', {});
  const target = 'https://review.crm.scalepoint-ventures.com/verify?loginToken=test';
  const result = await ctx.api.handleAuthReturn(target);
  assert.equal(result.handled, true);
  assert.equal(result.ok, true);
  assert.equal(ctx.browserCalls.some((call) => call.type === 'close'), true);
  assert.equal(ctx.sandbox.location.href, target);
  assert.equal(ctx.fetchCalls.length, 0);

  const custom = loadSso();
  await custom.api.startMobileSso('google', {});
  const customResult = await custom.api.handleAuthReturn(
    'spvcrm://verify?url=' + encodeURIComponent(target),
  );
  assert.equal(customResult.ok, true);
  assert.equal(custom.browserCalls.some((call) => call.type === 'close'), true);
  assert.equal(custom.sandbox.location.href, target);
  assert.equal(custom.fetchCalls.length, 0);
});

test('Restore Purchases stays visible in English and German on the signed-in Profile card', async () => {
  assert.match(workspaceSource, /Restore Purchases/);
  assert.match(workspaceSource, /Käufe wiederherstellen/);
  assert.match(css, /#spv-native-solo-card \[data-spv-account="restore-purchases"\]/);
  assert.match(css, /min-height:\s*44px/);
  assert.equal(/restore purchases|käufe wiederherstellen/i.test(html), false);

  for (const lang of ['en', 'de']) {
    const ctx = loadStack('https://acme.crm.scalepoint-ventures.com/settings/profile', lang, {
      revenueCatKey: 'rc_public_android_test',
      store: new Map([['spv.locale', lang]]),
    });
    await ctx.sandbox.SPVAppPreferences.start();
    await ctx.sandbox.SPVBillingBridge.start();
    ctx.sandbox.SPVNativeWorkspace.renderAccountPanel();
    const markup = ctx.document.getElementById('spv-native-account-panel').getAttribute('data-spv-account-markup');
    const expected = lang === 'de' ? 'Käufe wiederherstellen' : 'Restore Purchases';
    assert.match(markup, new RegExp(expected));
    assert.match(markup, /min-height:44px/);

    const card = ctx.createNode('div');
    card.id = 'spv-native-solo-card';
    card.setAttribute('id', 'spv-native-solo-card');
    const button = ctx.createNode('button');
    button.setAttribute('data-spv-account', 'restore-purchases');
    button.textContent = expected;
    button.innerText = expected;
    card.appendChild(button);
    ctx.document.body.appendChild(card);
    ctx.sandbox.GrowthOsNative.hidePurchaseUi(ctx.document);
    assert.equal(button.getAttribute('data-native-hide-purchase'), null);
    assert.notEqual(button.style.display, 'none');
    assert.equal(button.style['min-height'] === '44px' || /min-height:44px/.test(markup), true);
  }

  const login = loadStack('https://crm.scalepoint-ventures.com/welcome', 'en', {
    revenueCatKey: 'rc_public_android_test',
  });
  await login.sandbox.SPVBillingBridge.start();
  const panel = login.sandbox.SPVNativeWorkspace.renderAccountPanel();
  assert.equal(panel.visible, false);
  const account = login.document.getElementById('spv-native-account-panel');
  const loginMarkup = account ? String(account.innerHTML || account.getAttribute('data-spv-account-markup') || '') : '';
  assert.equal(/restore-purchases|Restore Purchases|Käufe wiederherstellen/i.test(loginMarkup), false);
});

test('login heading translates between German and English with the globe toggle', async () => {
  assert.match(bridgeSource, /Welcome to ScalePoint CRM/);
  assert.match(bridgeSource, /Willkommen bei ScalePoint CRM/);

  const store = new Map([['spv.locale', 'de']]);
  const ctx = loadStack('https://crm.scalepoint-ventures.com/welcome', 'de', { store });
  await ctx.sandbox.SPVAppPreferences.start();
  const heading = ctx.createNode('h1');
  heading.textContent = 'Willkommen bei ScalePoint CRM';
  heading.innerText = 'Willkommen bei ScalePoint CRM';
  const google = ctx.createNode('button');
  google.textContent = 'Mit Google fortfahren';
  google.innerText = 'Mit Google fortfahren';
  ctx.document.body.appendChild(heading);
  ctx.document.body.appendChild(google);

  ctx.sandbox.SPVNative.applyLoginChromeLocalization();
  assert.equal(heading.textContent, 'Willkommen bei ScalePoint CRM');

  await ctx.sandbox.SPVNativeWorkspace.setLocale('en');
  ctx.sandbox.SPVNative.applyLoginChromeLocalization();
  assert.equal(heading.textContent, 'Welcome to ScalePoint CRM');
  assert.equal(google.textContent, 'Continue with Google');
  assert.match(ctx.document.getElementById('spv-native-login-footer').innerHTML, /Privacy/);

  await ctx.sandbox.SPVNativeWorkspace.setLocale('de');
  ctx.sandbox.SPVNative.applyLoginChromeLocalization();
  assert.equal(heading.textContent, 'Willkommen bei ScalePoint CRM');
  assert.equal(google.textContent, 'Mit Google fortfahren');
});

test('v1.4.2 version bump keeps Android queries, cookie wipe, and bottom nav', () => {
  runApplyNative();
  assert.equal(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version, '1.4.2');
  assert.match(readFileSync(join(root, 'android/app/build.gradle'), 'utf8'), /versionName "1\.4\.2"/);
  assert.match(readFileSync(join(root, 'ios/App/App/Info.plist'), 'utf8'), /<string>1\.4\.2<\/string>/);
  assert.match(readFileSync(join(root, 'ios/App/App.xcodeproj/project.pbxproj'), 'utf8'), /MARKETING_VERSION = 1\.4\.2;/);
  const manifest = readFileSync(join(root, 'android/app/src/main/AndroidManifest.xml'), 'utf8');
  assert.match(manifest, /<queries>/);
  assert.match(manifest, /android:pathPrefix="\/verify"/);
  const mainActivity = readFileSync(
    join(root, 'android/app/src/main/java/com/scalepointventures/crm/MainActivity.java'),
    'utf8',
  );
  const iosBridge = readFileSync(join(root, 'ios/App/App/GrowthOsBridgeViewController.swift'), 'utf8');
  assert.match(mainActivity, /GrowthOsSession/);
  assert.match(mainActivity, /https:\/\/app\.crm\.scalepoint-ventures\.com\/auth\/google/);
  assert.match(iosBridge, /https:\/\/app\.crm\.scalepoint-ventures\.com\/auth\/google/);
  assert.match(workspaceSource, /#spv-native-bottom-nav/);
  assert.match(ssoSource, /#spv-native-sso-error|spv-native-sso-error/);
});
