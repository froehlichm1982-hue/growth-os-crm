import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const prefsSource = readFileSync(join(root, 'www/js/app-preferences.js'), 'utf8');
const navSource = readFileSync(join(root, 'www/js/bottom-nav.js'), 'utf8');
const billingSource = readFileSync(join(root, 'www/js/billing-bridge.js'), 'utf8');
const bridgeSource = readFileSync(join(root, 'www/js/native-bridge.js'), 'utf8');
const capacitorConfig = readFileSync(join(root, 'capacitor.config.ts'), 'utf8');
const packageJson = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

function createPreferences(store = new Map()) {
  return {
    store,
    get: async ({ key }) => ({ value: store.has(key) ? store.get(key) : null }),
    set: async ({ key, value }) => {
      store.set(key, String(value));
    },
  };
}

function loadPrefs(overrides = {}) {
  const Preferences = overrides.Preferences || createPreferences();
  const sandbox = {
    console,
    URL,
    Promise,
    navigator: { userAgent: 'GrowthOSCRMNative/1.0', language: 'en-US' },
    location: { href: 'https://crm.scalepoint-ventures.com/welcome' },
    document: { documentElement: { lang: 'en' } },
    Capacitor: {
      isNativePlatform: () => true,
      Plugins: { Preferences },
    },
    __SPV_PREFS_ALLOW_NON_NATIVE: true,
    ...overrides,
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.runInNewContext(prefsSource, sandbox, { filename: 'app-preferences.js' });
  return { api: sandbox.SPVAppPreferences, sandbox, Preferences };
}

function createDom(href) {
  const elements = new Map();
  const listeners = [];
  const documentElement = {
    lang: 'en',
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
    appendChild(node) {
      if (node.id) elements.set(node.id, node);
      node.parentElement = documentElement;
      return node;
    },
  };

  function createNode(tag) {
    const node = {
      tagName: String(tag).toUpperCase(),
      id: '',
      hidden: false,
      href: '',
      children: [],
      attrs: {},
      parentElement: null,
      style: {},
      className: '',
      innerHTML: '',
      textContent: '',
      setAttribute(name, value) {
        this.attrs[name] = String(value);
        if (name === 'href') this.href = String(value);
      },
      getAttribute(name) {
        return this.attrs[name] || null;
      },
      removeAttribute(name) {
        delete this.attrs[name];
      },
      appendChild(child) {
        child.parentElement = node;
        node.children.push(child);
        return child;
      },
      addEventListener() {},
      querySelector(selector) {
        if (selector === '.spv-nav-label') {
          return node.children.find((child) => child.className === 'spv-nav-label') || node._label || null;
        }
        return null;
      },
      querySelectorAll(selector) {
        if (selector === 'a[data-spv-tab]') {
          return node.children.filter((child) => child.attrs['data-spv-tab']);
        }
        return [];
      },
      closest() {
        return null;
      },
    };
    Object.defineProperty(node, 'innerHTML', {
      get() {
        return node._html || '';
      },
      set(value) {
        node._html = String(value);
        if (String(value).includes('spv-nav-label')) {
          node._label = { className: 'spv-nav-label', textContent: '' };
          node.children.push(node._label);
        }
      },
    });
    return node;
  }

  const document = {
    readyState: 'complete',
    documentElement,
    head: documentElement,
    body: createNode('body'),
    getElementById(id) {
      return elements.get(id) || null;
    },
    createElement: createNode,
    querySelectorAll() {
      return [];
    },
    addEventListener(type, handler) {
      listeners.push({ type, handler });
    },
  };

  return {
    document,
    location: {
      href,
      origin: new URL(href).origin,
      pathname: new URL(href).pathname,
    },
  };
}

function loadNav(href, lang = 'en') {
  const dom = createDom(href);
  dom.document.documentElement.lang = lang;
  const sandbox = {
    console,
    URL,
    Promise,
    navigator: { userAgent: 'GrowthOSCRMNative/1.0', language: lang === 'de' ? 'de-DE' : 'en-US' },
    location: dom.location,
    document: dom.document,
    history: {
      pushState() {},
      replaceState() {},
    },
    addEventListener() {},
    MutationObserver: class {
      observe() {}
    },
    Capacitor: {
      isNativePlatform: () => true,
      Plugins: {},
    },
    __SPV_BOTTOM_NAV_ALLOW_NON_NATIVE: true,
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.runInNewContext(prefsSource, sandbox, { filename: 'app-preferences.js' });
  vm.runInNewContext(navSource, sandbox, { filename: 'bottom-nav.js' });
  return { api: sandbox.SPVBottomNav, sandbox, document: dom.document };
}

function loadBilling(overrides = {}) {
  const configureCalls = [];
  const sandbox = {
    console,
    Promise,
    navigator: { userAgent: 'GrowthOSCRMNative/1.0' },
    Capacitor: {
      isNativePlatform: () => true,
      getPlatform: () => 'android',
      Plugins: {
        Purchases: {
          configure: async (opts) => {
            configureCalls.push(opts);
          },
          getOfferings: async () => ({ current: null }),
        },
      },
    },
    __SPV_BILLING_ALLOW_NON_NATIVE: true,
    ...overrides,
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.runInNewContext(billingSource, sandbox, { filename: 'billing-bridge.js' });
  return { api: sandbox.SPVBillingBridge, sandbox, configureCalls };
}

test('bottom nav stays hidden on login and appears on workspace object routes', () => {
  const login = loadNav('https://crm.scalepoint-ventures.com/welcome');
  assert.equal(login.api.shouldShowBottomNav('https://crm.scalepoint-ventures.com/welcome'), false);
  assert.equal(login.api.shouldShowBottomNav('https://acme.crm.scalepoint-ventures.com/'), false);
  const hidden = login.api.render();
  assert.equal(hidden.visible, false);

  const deals = loadNav('https://acme.crm.scalepoint-ventures.com/objects/opportunities');
  assert.equal(deals.api.shouldShowBottomNav(), true);
  assert.equal(deals.api.activeTabId('/objects/opportunities'), 'deals');
  assert.equal(deals.api.activeTabId('/objects/people'), 'contacts');
  assert.equal(deals.api.activeTabId('/objects/tasks'), 'tasks');
  assert.equal(deals.api.activeTabId('/settings/profile'), 'profile');
  const shown = deals.api.render();
  assert.equal(shown.visible, true);
  assert.equal(shown.active, 'deals');
  assert.equal(deals.document.documentElement.classList.contains('spv-native-bottom-nav'), true);
  const nav = deals.document.getElementById('spv-native-bottom-nav');
  assert.equal(nav.hidden, false);
  assert.equal(nav.children.length, 4);
  assert.equal(nav.children[0].href, 'https://acme.crm.scalepoint-ventures.com/objects/opportunities');
  assert.equal(nav.children[1].href, 'https://acme.crm.scalepoint-ventures.com/objects/people');
  assert.equal(nav.children[2].href, 'https://acme.crm.scalepoint-ventures.com/objects/tasks');
  assert.equal(nav.children[3].href, 'https://acme.crm.scalepoint-ventures.com/settings/profile');
});

test('bottom nav uses distinct outline icons for contacts and profile', () => {
  assert.match(navSource, /id === "contacts"/);
  assert.match(navSource, /id === "profile"|return open \+/);
  const contactsBlock = navSource.slice(navSource.indexOf('id === "contacts"'), navSource.indexOf('id === "tasks"'));
  const profileBlock = navSource.slice(navSource.lastIndexOf("return open +"));
  assert.match(contactsBlock, /circle cx="9\.5"/);
  assert.match(contactsBlock, /M16\.15 5\.05/);
  assert.match(profileBlock, /circle cx="12" cy="12"/);
  assert.equal(contactsBlock.includes('circle cx="12" cy="12"'), false);
  assert.notEqual(contactsBlock, profileBlock);
  assert.match(navSource, /stroke-width:1\.75/);
});

test('bottom nav labels switch between English and German', () => {
  const english = loadNav('https://acme.crm.scalepoint-ventures.com/objects/people', 'en');
  english.api.render();
  const enNav = english.document.getElementById('spv-native-bottom-nav');
  assert.equal(enNav.children[1].querySelector('.spv-nav-label').textContent, 'Contacts');
  assert.equal(enNav.children[2].querySelector('.spv-nav-label').textContent, 'Tasks');
  assert.equal(enNav.children[3].querySelector('.spv-nav-label').textContent, 'Profile');

  const german = loadNav('https://acme.crm.scalepoint-ventures.com/objects/tasks', 'de');
  german.api.render();
  const deNav = german.document.getElementById('spv-native-bottom-nav');
  assert.equal(deNav.children[1].querySelector('.spv-nav-label').textContent, 'Kontakte');
  assert.equal(deNav.children[2].querySelector('.spv-nav-label').textContent, 'Aufgaben');
  assert.equal(deNav.children[3].querySelector('.spv-nav-label').textContent, 'Profil');
});

test('preferences persist workspace subdomain and locale, then restore the workspace URL', async () => {
  const store = new Map();
  const Preferences = createPreferences(store);
  const first = loadPrefs({
    Preferences,
    location: { href: 'https://acme.crm.scalepoint-ventures.com/objects/opportunities' },
    document: { documentElement: { lang: 'de' } },
    navigator: { userAgent: 'GrowthOSCRMNative/1.0', language: 'de-DE' },
  });
  await first.api.captureCurrentContext();
  assert.equal(store.get(first.api.WORKSPACE_KEY), 'acme');
  assert.equal(store.get(first.api.LOCALE_KEY), 'de');
  assert.equal(first.api.workspaceUrl('acme'), 'https://acme.crm.scalepoint-ventures.com/objects/opportunities');
  assert.equal(first.api.workspaceFromHost('evil.example'), '');
  assert.equal(first.api.workspaceFromHost('acme.crm.scalepoint-ventures.com.evil.example'), '');

  const returning = loadPrefs({
    Preferences,
    location: { href: 'https://crm.scalepoint-ventures.com/welcome' },
  });
  returning.api.resetForTests();
  const restored = await returning.api.restoreWorkspace({ navigate: false, force: true });
  assert.equal(restored.restored, true);
  assert.equal(restored.url, 'https://acme.crm.scalepoint-ventures.com/objects/opportunities');
  assert.equal(restored.locale, 'de');
  assert.equal(
    returning.api.shouldRestoreWorkspace('https://crm.scalepoint-ventures.com/auth/google', 'acme'),
    false,
  );
});

test('RevenueCat billing bridge is a safe no-op until public API keys exist', async () => {
  assert.equal(packageJson.dependencies['@revenuecat/purchases-capacitor'], '11.3.3');
  assert.equal(packageJson.dependencies['@capacitor/preferences'], '7.0.4');
  assert.match(billingSource, /com\.scalepointventures\.crm\.solo\.monthly/);
  assert.match(billingSource, /com\.scalepointventures\.crm\.solo\.yearly/);
  assert.match(billingSource, /spv_crm_solo_monthly/);
  assert.match(billingSource, /spv_crm_solo_yearly/);
  assert.equal('spv_crm_solo_monthly'.length <= 40, true);
  assert.equal('spv_crm_solo_yearly'.length <= 40, true);
  assert.equal(billingSource.includes('team'), false);
  assert.equal(billingSource.includes('b2b'), false);

  const missing = loadBilling();
  assert.equal(missing.api.SKUS.soloMonthly, 'spv_crm_solo_monthly');
  assert.equal(missing.api.SKUS.soloYearly, 'spv_crm_solo_yearly');
  const snapshot = missing.api.status();
  assert.equal(snapshot.ready, false);
  assert.equal(snapshot.reason, 'missing-api-key');
  assert.equal(snapshot.skus.soloMonthly, 'spv_crm_solo_monthly');
  const started = await missing.api.start();
  assert.equal(started.reason, 'missing-api-key');
  assert.equal(missing.configureCalls.length, 0);
  const offerings = await missing.api.getOfferings();
  assert.equal(offerings.ok, false);
  const purchase = await missing.api.purchaseSku(missing.api.SKUS.soloMonthly);
  assert.equal(purchase.ok, false);
  assert.equal(purchase.reason, 'missing-api-key');

  const ios = loadBilling({
    Capacitor: {
      isNativePlatform: () => true,
      getPlatform: () => 'ios',
      Plugins: {},
    },
  });
  assert.equal(ios.api.SKUS.soloMonthly, 'com.scalepointventures.crm.solo.monthly');
  assert.equal(ios.api.SKUS.soloYearly, 'com.scalepointventures.crm.solo.yearly');

  const configured = loadBilling({ SPV_REVENUECAT_API_KEY: 'rc_public_test_key' });
  const ready = await configured.api.configure();
  assert.equal(ready.configured, true);
  assert.equal(configured.configureCalls.length, 1);
  assert.equal(configured.configureCalls[0].apiKey, 'rc_public_test_key');
});

test('startup hides splash quickly and native chrome covers login footer plus web pill', () => {
  assert.match(capacitorConfig, /launchShowDuration:\s*0/);
  assert.match(capacitorConfig, /launchAutoHide:\s*false/);
  assert.match(bridgeSource, /hideSplashSoon/);
  assert.match(bridgeSource, /DOMContentLoaded/);
  assert.match(bridgeSource, /spv-native-login-footer/);
  assert.match(bridgeSource, /Datenschutz/);
  assert.match(navSource, /sf2sygb/);
  assert.match(navSource, /env\(safe-area-inset-bottom/);
  assert.match(navSource, /#F5F5F0/);
  assert.match(navSource, /#469189/);
});
