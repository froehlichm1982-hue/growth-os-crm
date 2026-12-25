import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const prefsSource = readFileSync(join(root, 'www/js/app-preferences.js'), 'utf8');
const workspaceSource = readFileSync(join(root, 'www/js/native-workspace.js'), 'utf8');
const applyNative = join(root, 'scripts/apply-native-config.mjs');

function createPreferences(store = new Map()) {
  return {
    store,
    get: async ({ key }) => ({ value: store.has(key) ? store.get(key) : null }),
    set: async ({ key, value }) => {
      store.set(key, String(value));
    },
    remove: async ({ key }) => {
      store.delete(key);
    },
  };
}

function createStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    get length() {
      return data.size;
    },
    key(index) {
      return [...data.keys()][index] || null;
    },
    getItem(key) {
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      data.set(String(key), String(value));
    },
    removeItem(key) {
      data.delete(String(key));
    },
    clear() {
      data.clear();
    },
  };
}

function createDom(href, lang = 'en') {
  const elements = new Map();
  const nodes = [];
  const cookieWrites = [];
  let cookieValue = 'tokenPair=session-token; theme=light';

  function createNode(tag) {
    const node = {
      tagName: String(tag).toUpperCase(),
      id: '',
      hidden: false,
      href: '',
      children: [],
      attrs: {},
      attributes: [],
      parentElement: null,
      parentNode: null,
      style: { display: '' },
      className: '',
      textContent: '',
      innerText: '',
      checked: false,
      offsetWidth: 120,
      offsetHeight: 44,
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
        this.attributes = Object.keys(this.attrs).map((attrName) => ({
          name: attrName,
          value: this.attrs[attrName],
        }));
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
        child.parentNode = node;
        node.children.push(child);
        if (child.id) elements.set(child.id, child);
        return child;
      },
      insertBefore(child) {
        return node.appendChild(child);
      },
      addEventListener() {},
      click() {
        node._clicked = true;
      },
      closest() {
        return null;
      },
      querySelector() {
        return null;
      },
      querySelectorAll() {
        return [];
      },
    };
    Object.defineProperty(node, 'innerHTML', {
      get() {
        return node._html || '';
      },
      set(value) {
        node._html = String(value);
      },
    });
    nodes.push(node);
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
    get cookie() {
      return cookieValue;
    },
    set cookie(next) {
      cookieWrites.push(String(next));
      const [pair] = String(next).split(';');
      const name = String(pair.split('=')[0] || '').trim();
      if (/expires=Thu, 01 Jan 1970/i.test(String(next))) {
        cookieValue = cookieValue
          .split(';')
          .map((part) => part.trim())
          .filter((part) => part && !part.startsWith(`${name}=`))
          .join('; ');
      }
    },
    getElementById(id) {
      return elements.get(id) || null;
    },
    createElement: createNode,
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
    addEventListener() {},
    dispatchEvent() {
      return true;
    },
  };
  documentElement.appendChild(body);
  return {
    document,
    location: {
      href,
      origin: new URL(href).origin,
      pathname: new URL(href).pathname,
      hostname: new URL(href).hostname,
      replace(next) {
        this.href = String(next);
        this.replaced = String(next);
      },
    },
    cookieWrites,
  };
}

function loadStack(href, lang = 'en', store = new Map(), extras = {}) {
  const Preferences = createPreferences(store);
  const fetchCalls = [];
  const nativeCalls = [];
  const capacitorCookieClears = [];
  const iosMessages = [];
  const dom = createDom(href, lang);
  const sandbox = {
    console,
    URL,
    Promise,
    JSON,
    CustomEvent: class {
      constructor(type, init) {
        this.type = type;
        this.detail = init && init.detail;
      }
    },
    navigator: { userAgent: 'GrowthOSCRMNative/1.0', language: lang === 'de' ? 'de-DE' : 'en-US' },
    location: dom.location,
    document: dom.document,
    localStorage: createStorage({
      tokenPair: '{"refreshToken":{"token":"refresh-1"}}',
      tokenPairState: '{"refreshToken":{"token":"refresh-1"}}',
      isCookieAuthActiveState: 'true',
      'spv.lastWorkspaceSubdomain': 'acme',
      currentWorkspaceState: '{"id":"ws"}',
      theme: 'light',
    }),
    sessionStorage: createStorage({
      workspaceSession: 'active',
      draft: 'keep-until-cleared',
    }),
    history: { length: 2, pushState() {}, replaceState() {}, back() {} },
    innerWidth: 390,
    setTimeout,
    clearTimeout,
    addEventListener() {},
    dispatchEvent() {},
    MutationObserver: class {
      observe() {}
    },
    fetch: async (url, init) => {
      fetchCalls.push({ url, init });
      return { ok: true };
    },
    Capacitor: {
      isNativePlatform: () => true,
      Plugins: {
        Preferences,
        CapacitorCookies: {
          clearAllCookies: async () => {
            capacitorCookieClears.push('clearAllCookies');
          },
        },
      },
    },
    GrowthOsSession: {
      clearSessionCookies(callbackId) {
        nativeCalls.push({ method: 'clearSessionCookies', callbackId });
        if (typeof sandbox.__SPV_NATIVE_SESSION_CLEARED === 'function') {
          sandbox.__SPV_NATIVE_SESSION_CLEARED(callbackId);
        }
      },
      signOutNative(callbackId) {
        nativeCalls.push({ method: 'signOutNative', callbackId });
        if (typeof sandbox.__SPV_NATIVE_SESSION_CLEARED === 'function') {
          sandbox.__SPV_NATIVE_SESSION_CLEARED(callbackId);
        }
      },
    },
    webkit: extras.ios
      ? {
          messageHandlers: {
            GrowthOsSession: {
              postMessage(payload) {
                iosMessages.push(payload);
                if (typeof sandbox.__SPV_NATIVE_SESSION_CLEARED === 'function') {
                  sandbox.__SPV_NATIVE_SESSION_CLEARED(payload && payload.callbackId);
                }
              },
            },
          },
        }
      : undefined,
    __SPV_PREFS_ALLOW_NON_NATIVE: true,
    __SPV_WORKSPACE_ALLOW_NON_NATIVE: true,
  };
  if (extras.ios) {
    delete sandbox.GrowthOsSession;
  }
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.runInNewContext(prefsSource, sandbox, { filename: 'app-preferences.js' });
  vm.runInNewContext(workspaceSource, sandbox, { filename: 'native-workspace.js' });
  return {
    sandbox,
    document: dom.document,
    Preferences,
    store,
    dom,
    fetchCalls,
    nativeCalls,
    capacitorCookieClears,
    iosMessages,
  };
}

test('sign out wipes native cookies, clears workspace restore, and returns to the login origin', async () => {
  const store = new Map([['spv.lastWorkspaceSubdomain', 'acme']]);
  const ctx = loadStack('https://acme.crm.scalepoint-ventures.com/settings/profile', 'en', store);
  const result = await ctx.sandbox.SPVNativeWorkspace.signOut();
  assert.equal(result.ok, true);
  assert.equal(result.method, 'session-cleared');
  assert.equal(ctx.capacitorCookieClears.includes('clearAllCookies'), true);
  assert.equal(ctx.nativeCalls.some((entry) => entry.method === 'clearSessionCookies'), true);
  assert.equal(store.has('spv.lastWorkspaceSubdomain'), false);
  assert.equal(store.get('spv.loggedOut'), '1');
  assert.equal(ctx.sandbox.localStorage.getItem('tokenPair'), null);
  assert.equal(ctx.sandbox.localStorage.getItem('tokenPairState'), null);
  assert.equal(ctx.sandbox.localStorage.getItem('isCookieAuthActiveState'), null);
  assert.equal(ctx.sandbox.localStorage.getItem('spv.lastWorkspaceSubdomain'), null);
  assert.equal(ctx.sandbox.localStorage.getItem('currentWorkspaceState'), null);
  assert.equal(ctx.sandbox.localStorage.getItem('theme'), 'light');
  assert.equal(ctx.sandbox.sessionStorage.length, 0);
  assert.equal(
    ctx.fetchCalls.some((call) => call.url === 'https://acme.crm.scalepoint-ventures.com/metadata'),
    true,
  );
  assert.equal(
    ctx.fetchCalls.some((call) => call.url === 'https://app.crm.scalepoint-ventures.com/metadata'),
    true,
  );
  assert.equal(
    ctx.fetchCalls.some((call) => call.url === 'https://crm.scalepoint-ventures.com/metadata'),
    true,
  );
  assert.equal(
    ctx.fetchCalls.every((call) => call.init && call.init.credentials === 'include'),
    true,
  );
  assert.match(String(ctx.fetchCalls[0].init.body), /signOut/);
  assert.equal(ctx.sandbox.location.replaced, 'https://crm.scalepoint-ventures.com');

  ctx.sandbox.location.href = 'https://crm.scalepoint-ventures.com/';
  ctx.sandbox.__SPV_SIGNING_OUT = false;
  ctx.sandbox.SPVAppPreferences.resetForTests();
  const restored = await ctx.sandbox.SPVAppPreferences.restoreWorkspace({ navigate: true, force: true });
  assert.equal(restored.restored, false);
  assert.equal(restored.reason, 'logged-out');
  assert.equal(ctx.sandbox.location.href, 'https://crm.scalepoint-ventures.com/');
});

test('logged-out flag blocks auto-redirect even if a workspace preference is still present', async () => {
  const store = new Map([
    ['spv.lastWorkspaceSubdomain', 'acme'],
    ['spv.loggedOut', '1'],
  ]);
  const ctx = loadStack('https://crm.scalepoint-ventures.com/welcome', 'de', store);
  const restored = await ctx.sandbox.SPVAppPreferences.restoreWorkspace({ navigate: true, force: true });
  assert.equal(restored.restored, false);
  assert.equal(restored.reason, 'logged-out');
  assert.equal(ctx.sandbox.location.href, 'https://crm.scalepoint-ventures.com/welcome');
});

test('iOS sign out posts to the GrowthOsSession website-data bridge', async () => {
  const store = new Map([['spv.lastWorkspaceSubdomain', 'acme']]);
  const ctx = loadStack('https://acme.crm.scalepoint-ventures.com/settings/profile', 'en', store, {
    ios: true,
  });
  const result = await ctx.sandbox.SPVNativeWorkspace.signOut();
  assert.equal(result.ok, true);
  assert.equal(ctx.iosMessages.length > 0, true);
  assert.equal(ctx.iosMessages[0].action, 'clearSessionCookies');
  assert.equal(ctx.capacitorCookieClears.includes('clearAllCookies'), true);
  assert.equal(store.has('spv.lastWorkspaceSubdomain'), false);
  assert.equal(ctx.sandbox.location.replaced, 'https://crm.scalepoint-ventures.com');
});

test('apply-native injects the cookie-wipe bridge into Android and iOS wrappers', () => {
  const applied = spawnSync(process.execPath, [applyNative], {
    cwd: root,
    encoding: 'utf8',
  });
  assert.equal(applied.status, 0, applied.stderr || applied.stdout);

  const mainActivity = readFileSync(
    join(root, 'android/app/src/main/java/com/scalepointventures/crm/MainActivity.java'),
    'utf8',
  );
  assert.match(mainActivity, /addJavascriptInterface\(new SessionBridge\(\), "GrowthOsSession"\)/);
  assert.match(mainActivity, /@JavascriptInterface/);
  assert.match(mainActivity, /clearSessionCookies/);
  assert.match(mainActivity, /signOutNative/);
  assert.match(mainActivity, /CookieManager\.getInstance\(\)\.removeAllCookies|cookieManager\.removeAllCookies/);
  assert.match(mainActivity, /cookieManager\.flush\(\)/);
  assert.match(mainActivity, /WebStorage\.getInstance\(\)\.deleteAllData\(\)/);
  assert.match(mainActivity, /webView\.clearCache\(true\)/);

  const ios = readFileSync(join(root, 'ios/App/App/GrowthOsBridgeViewController.swift'), 'utf8');
  assert.match(ios, /WKScriptMessageHandler/);
  assert.match(ios, /GrowthOsSession/);
  assert.match(ios, /clearSessionCookies/);
  assert.match(ios, /signOutNative/);
  assert.match(ios, /WKWebsiteDataStore\.default\(\)/);
  assert.match(ios, /httpCookieStore/);
  assert.match(ios, /WKWebsiteDataStore\.allWebsiteDataTypes\(\)/);
  assert.match(ios, /modifiedSince: Date\.distantPast/);

  const appGradle = readFileSync(join(root, 'android/app/build.gradle'), 'utf8');
  assert.match(appGradle, /versionName "1\.4\.2"/);
  assert.match(readFileSync(join(root, 'package.json'), 'utf8'), /"version": "1\.4\.2"/);
});
