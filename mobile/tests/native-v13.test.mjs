import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(join(root, 'www/css/native-mode.css'), 'utf8');
const bridgeSource = readFileSync(join(root, 'www/js/native-bridge.js'), 'utf8');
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

  function createNode(tag) {
    const node = {
      tagName: String(tag).toUpperCase(),
      id: '',
      hidden: false,
      href: '',
      children: [],
      attrs: {},
      parentElement: null,
      style: {
        setProperty(name, value) {
          this[name] = value;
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
        if (child.id) elements.set(child.id, child);
        return child;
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
  documentElement.classList = {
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
  };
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
      search: new URL(href).search,
      replace(next) {
        this.href = String(next);
        this.replaced = String(next);
      },
    },
  };
}

function loadBridge(href, lang = 'en', store = new Map()) {
  const Preferences = createPreferences(store);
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
    dispatchEvent() {},
    MutationObserver: class {
      observe() {}
    },
    Capacitor: {
      isNativePlatform: () => true,
      Plugins: { Preferences },
    },
    __SPV_PREFS_ALLOW_NON_NATIVE: true,
    __SPV_WORKSPACE_ALLOW_NON_NATIVE: true,
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.runInNewContext(prefsSource, sandbox, { filename: 'app-preferences.js' });
  vm.runInNewContext(workspaceSource, sandbox, { filename: 'native-workspace.js' });
  vm.runInNewContext(bridgeSource, sandbox, { filename: 'native-bridge.js' });
  return { sandbox, document: dom.document, store, Preferences };
}

test('login footer CSS pins the mini-footer above an 844px fold', () => {
  assert.match(css, /#spv-native-login-footer\s*\{[^}]*position:\s*fixed\s*!important/);
  assert.match(css, /#spv-native-login-footer\s*\{[^}]*bottom:\s*0/);
  assert.match(css, /#spv-native-login-footer\s*\{[^}]*max-height:\s*72px/);
  assert.match(css, /html\.growth-os-native\.spv-login-screen[\s\S]*max-height:\s*100dvh/);
  assert.match(css, /padding-bottom:\s*calc\(72px \+ env\(safe-area-inset-bottom/);
  assert.match(bridgeSource, /position:fixed!important;left:0;right:0;bottom:0/);
  assert.match(css, /#spv-native-login-locale\s*\{[^}]*min-width:\s*44px/);
  assert.match(css, /#spv-native-login-locale\s*\{[^}]*min-height:\s*44px/);
  assert.match(css, /#spv-native-login-locale\s*\{[^}]*width:\s*44px/);
  assert.match(css, /#spv-native-login-locale\s*\{[^}]*height:\s*44px/);
});

test('native CSS keeps 44px touch targets and mobile card lists', () => {
  assert.match(css, /min-width:\s*44px/);
  assert.match(css, /min-height:\s*44px/);
  assert.match(css, /html\.growth-os-native button/);
  assert.match(css, /\[role="button"\]/);
  assert.match(css, /\[class\*="chip"\]/);
  assert.match(css, /@media \(max-width: 640px\)/);
  assert.match(css, /border-radius:\s*14px/);
  assert.match(css, /color:\s*#111e32/);
  assert.match(css, /background:\s*#ffffff/);
  assert.match(css, /overflow:\s*visible/);
  assert.match(css, /66px \+ 16px \+ env\(safe-area-inset-bottom/);
  assert.match(bridgeSource, /min-width:44px!important;min-height:44px!important/);
});

test('login language toggle uses the shared locale store and CRM keys', async () => {
  const store = new Map([['spv.locale', 'en']]);
  const ctx = loadBridge('https://crm.scalepoint-ventures.com/welcome', 'en', store);
  const shown = ctx.sandbox.SPVNative.applyLoginLocaleToggle();
  const button = ctx.document.getElementById('spv-native-login-locale');
  assert.equal(shown.visible, true);
  assert.equal(button.hidden, false);
  assert.equal(button.textContent, '🌐');
  assert.equal(button.style['min-width'], '44px');
  assert.equal(button.style.height, '44px');

  await ctx.sandbox.SPVNativeWorkspace.setLocale('de');
  assert.equal(store.get('spv.locale'), 'de');
  assert.equal(ctx.document.documentElement.lang, 'de');
  assert.equal(ctx.sandbox.localStorage.getItem('locale'), 'de');
  assert.equal(ctx.sandbox.localStorage.getItem('i18nextLng'), 'de');
  assert.equal(ctx.sandbox.sessionStorage.getItem('lang'), 'de');
  const footer = ctx.sandbox.SPVNative.applyNativeLoginFooter();
  assert.equal(footer.locale, 'de');
  assert.match(ctx.document.getElementById('spv-native-login-footer').innerHTML, /Datenschutz/);
});

test('offline overlay is branded and retries the live CRM origin', () => {
  const ctx = loadBridge('https://crm.scalepoint-ventures.com/welcome', 'de');
  ctx.sandbox.SPVNative.setOffline(true);
  const overlay = ctx.document.getElementById('spv-native-offline-overlay');
  assert.equal(overlay.hidden, false);
  assert.match(overlay.innerHTML, /ScalePoint CRM/);
  assert.match(overlay.innerHTML, /Erneut versuchen/);
  assert.match(css, /#spv-native-offline-overlay button\s*\{[^}]*min-height:\s*44px/);
  ctx.sandbox.navigator.onLine = true;
  ctx.sandbox.SPVNative.retryCrmWhenOnline();
  assert.equal(ctx.sandbox.location.href, 'https://crm.scalepoint-ventures.com');
});

test('apply-native injects Android and iOS main-frame offline fallbacks and bumps 1.4.1', () => {
  const applied = spawnSync(process.execPath, [applyNative], {
    cwd: root,
    encoding: 'utf8',
  });
  assert.equal(applied.status, 0, applied.stderr || applied.stdout);

  const mainActivity = readFileSync(
    join(root, 'android/app/src/main/java/com/scalepointventures/crm/MainActivity.java'),
    'utf8',
  );
  assert.match(mainActivity, /onReceivedError/);
  assert.match(mainActivity, /ERROR_HOST_LOOKUP/);
  assert.match(mainActivity, /ERROR_CONNECT/);
  assert.match(mainActivity, /ERROR_TIMEOUT/);
  assert.match(mainActivity, /ERROR_INTERNET_DISCONNECTED/);
  assert.match(mainActivity, /isNetworkConnected/);
  assert.match(mainActivity, /isForMainFrame/);
  assert.match(mainActivity, /file:\/\/\/android_asset\/public\/index\.html\?offline=1/);
  assert.match(mainActivity, /GrowthOsSession/);
  assert.match(mainActivity, /removeAllCookies/);

  const ios = readFileSync(join(root, 'ios/App/App/GrowthOsBridgeViewController.swift'), 'utf8');
  assert.match(ios, /didFailProvisionalNavigation/);
  assert.match(ios, /NSURLErrorNotConnectedToInternet/);
  assert.match(ios, /offline=1/);
  assert.match(ios, /loadOfflineShell/);
  assert.match(ios, /GrowthOsSession/);
  assert.match(ios, /WKWebsiteDataStore\.default\(\)/);

  const manifest = readFileSync(join(root, 'android/app/src/main/AndroidManifest.xml'), 'utf8');
  assert.match(manifest, /ACCESS_NETWORK_STATE/);

  assert.equal(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version, '1.4.1');
  assert.match(readFileSync(join(root, 'android/app/build.gradle'), 'utf8'), /versionName "1\.4\.1"/);
  assert.match(readFileSync(join(root, 'ios/App/App/Info.plist'), 'utf8'), /<string>1\.4\.1<\/string>/);
  assert.match(readFileSync(join(root, 'ios/App/App.xcodeproj/project.pbxproj'), 'utf8'), /MARKETING_VERSION = 1\.4\.1;/);
  assert.match(readFileSync(join(root, 'android/app/src/main/res/values/strings.xml'), 'utf8'), /SPV CRM/);
});

test('workspace restore lands directly on deals and P0 sidebar exclusion stays intact', () => {
  assert.match(workspaceSource, /#spv-native-bottom-nav/);
  assert.match(workspaceSource, /id\.indexOf\("spv-"\) === 0/);
  assert.match(workspaceSource, /location\.replace/);
  const ctx = loadBridge('https://crm.scalepoint-ventures.com/welcome', 'en');
  assert.equal(
    ctx.sandbox.SPVAppPreferences.workspaceUrl('acme'),
    'https://acme.crm.scalepoint-ventures.com/objects/opportunities',
  );
});
