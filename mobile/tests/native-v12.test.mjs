import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const prefsSource = readFileSync(join(root, 'www/js/app-preferences.js'), 'utf8');
const navSource = readFileSync(join(root, 'www/js/bottom-nav.js'), 'utf8');
const workspaceSource = readFileSync(join(root, 'www/js/native-workspace.js'), 'utf8');
const bridgeSource = readFileSync(join(root, 'www/js/native-bridge.js'), 'utf8');
const reviewSource = readFileSync(join(root, 'www/js/in-app-review.js'), 'utf8');

function pngSize(path) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  let data = readFileSync(path);
  for (let attempt = 0; attempt < 5 && (data.length < 24 || !data.subarray(0, 8).equals(signature)); attempt++) {
    const waitUntil = Date.now() + 20;
    while (Date.now() < waitUntil) {}
    data = readFileSync(path);
  }
  assert.equal(data.subarray(0, 8).equals(signature), true);
  return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
}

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
      checked: false,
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
      insertBefore(child) {
        return node.appendChild(child);
      },
      addEventListener() {},
      click() {
        node._clicked = true;
      },
      closest(selector) {
        if (selector === '#spv-native-login-footer' && (node.id === 'spv-native-login-footer' || node.parentElement?.id === 'spv-native-login-footer')) {
          return node.id === 'spv-native-login-footer' ? node : node.parentElement;
        }
        if (selector === '#spv-native-account-panel' && (node.id === 'spv-native-account-panel' || node.parentElement?.id === 'spv-native-account-panel')) {
          return node.id === 'spv-native-account-panel' ? node : node.parentElement;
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
        if (selector === 'a') return all.filter((item) => item.tagName === 'A');
        if (selector === 'a[data-spv-tab]') {
          return all.filter((item) => item.attrs && item.attrs['data-spv-tab']);
        }
        if (selector === '.spv-nav-label') return all.filter((item) => item.className === 'spv-nav-label');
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
        const hrefs = [...String(value).matchAll(/href="([^"]+)"/g)].map((match) => match[1]);
        const labels = [...String(value).matchAll(/>([^<]+)</g)].map((match) => match[1]).filter((text) => text !== '·');
        hrefs.forEach((itemHref, index) => {
          const link = createNode(String(value).includes('<button') && index > 1 ? 'a' : 'a');
          link.href = itemHref;
          link.setAttribute('href', itemHref);
          link.textContent = labels[index] || '';
          link.parentElement = node;
          node.children.push(link);
        });
        if (String(value).includes('data-spv-account="sign-out"') || String(value).includes("data-spv-account='sign-out'")) {
          const button = createNode('button');
          button.setAttribute('data-spv-account', 'sign-out');
          button.textContent = lang === 'de' ? 'Abmelden' : 'Sign out';
          button.parentElement = node;
          node.children.push(button);
        }
        if (String(value).includes('spv-nav-label')) {
          node._label = { className: 'spv-nav-label', textContent: '', attrs: {} };
          node.children.push(node._label);
        }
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
  const legacy = createNode('div');
  const privacy = createNode('a');
  privacy.href = 'https://scalepoint-ventures.com/en/privacy';
  privacy.setAttribute('href', privacy.href);
  privacy.textContent = 'Privacy';
  const terms = createNode('a');
  terms.href = 'https://scalepoint-ventures.com/en/legal-notice';
  terms.setAttribute('href', terms.href);
  terms.textContent = 'Terms';
  legacy.appendChild(privacy);
  legacy.appendChild(terms);
  body.appendChild(legacy);

  const password = createNode('input');
  password.id = 'sign-in-up-password';
  password.setAttribute('id', 'sign-in-up-password');
  password.setAttribute('type', 'password');
  body.appendChild(password);

  const reveal = createNode('button');
  reveal.id = 'reveal-password-button';
  reveal.setAttribute('id', 'reveal-password-button');
  reveal.setAttribute('aria-label', 'Show password');
  reveal.textContent = '👁';
  body.appendChild(reveal);

  const logout = createNode('button');
  logout.setAttribute('aria-label', 'Sign out');
  logout.textContent = 'Sign out';
  body.appendChild(logout);

  const document = {
    readyState: 'complete',
    documentElement,
    head: documentElement,
    body,
    getElementById(id) {
      return elements.get(id) || null;
    },
    createElement: createNode,
    querySelector(selector) {
      return document.querySelectorAll(selector)[0] || null;
    },
    querySelectorAll(selector) {
      const all = [documentElement, body, ...nodes];
      if (selector.includes('portal.scalepoint-ventures.com') || selector.includes('scalepoint-ventures.com')) {
        return all.filter((item) => item.tagName === 'A' && /scalepoint-ventures\.com|portal\.scalepoint-ventures\.com/.test(item.href || item.getAttribute('href') || ''));
      }
      if (selector.includes('reveal-password-button') || selector.includes("input, button")) {
        return all.filter((item) => item.tagName === 'INPUT' || item.tagName === 'BUTTON');
      }
      if (selector.includes("Sign out") || selector.includes("a, button")) {
        return all.filter((item) => item.tagName === 'A' || item.tagName === 'BUTTON' || item.attrs['role'] === 'button');
      }
      if (selector.includes('role=\'dialog\'') || selector.includes('[role=\'dialog\']')) {
        return all.filter((item) => item.attrs.role === 'dialog' || item.attrs['aria-modal'] === 'true');
      }
      if (selector === 'a') return all.filter((item) => item.tagName === 'A');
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
    legacy,
    password,
    reveal,
    logout,
  };
}

function loadStack(href, lang = 'en', store = new Map()) {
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
    KeyboardEvent: class {
      constructor(type, init) {
        this.type = type;
        this.key = init && init.key;
      }
    },
    navigator: { userAgent: 'GrowthOSCRMNative/1.0', language: lang === 'de' ? 'de-DE' : 'en-US' },
    location: dom.location,
    document: Object.assign(dom.document, { cookie: 'tokenPair=abc' }),
    localStorage: {
      data: new Map([['tokenPair', 'abc'], ['spv.lastWorkspaceSubdomain', 'acme'], ['theme', 'light']]),
      get length() {
        return this.data.size;
      },
      key(index) {
        return [...this.data.keys()][index] || null;
      },
      getItem(key) {
        return this.data.has(key) ? this.data.get(key) : null;
      },
      setItem(key, value) {
        this.data.set(key, String(value));
      },
      removeItem(key) {
        this.data.delete(key);
      },
      clear() {
        this.data.clear();
      },
    },
    sessionStorage: {
      data: new Map([['workspaceSession', '1']]),
      get length() {
        return this.data.size;
      },
      key(index) {
        return [...this.data.keys()][index] || null;
      },
      getItem(key) {
        return this.data.has(key) ? this.data.get(key) : null;
      },
      setItem(key, value) {
        this.data.set(key, String(value));
      },
      removeItem(key) {
        this.data.delete(key);
      },
      clear() {
        this.data.clear();
      },
    },
    fetch: async () => ({ ok: true }),
    history: { length: 2, pushState() {}, replaceState() {}, back() {} },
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
    __SPV_BOTTOM_NAV_ALLOW_NON_NATIVE: true,
    __SPV_WORKSPACE_ALLOW_NON_NATIVE: true,
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.runInNewContext(prefsSource, sandbox, { filename: 'app-preferences.js' });
  vm.runInNewContext(navSource, sandbox, { filename: 'bottom-nav.js' });
  vm.runInNewContext(workspaceSource, sandbox, { filename: 'native-workspace.js' });
  vm.runInNewContext(bridgeSource, sandbox, { filename: 'native-bridge.js' });
  return { sandbox, document: dom.document, Preferences, store, dom };
}

test('login mini-footer stays visible and uses the live legal URLs', () => {
  const ctx = loadStack('https://crm.scalepoint-ventures.com/welcome', 'en');
  const result = ctx.sandbox.SPVNative.applyNativeLoginFooter();
  const footer = ctx.document.getElementById('spv-native-login-footer');
  assert.equal(result.visible, true);
  assert.equal(footer.hidden, false);
  assert.equal(footer.getAttribute('data-spv-hide-login-chrome'), null);
  assert.match(footer.getAttribute('data-spv-footer'), /Privacy/);
  assert.match(footer.getAttribute('data-spv-footer'), /Terms/);
  assert.match(footer.getAttribute('data-spv-footer'), /Support/);
  assert.match(bridgeSource, /growthos\/legal\/privacy/);
  assert.match(bridgeSource, /growthos\/legal\/terms/);
  assert.match(bridgeSource, /growthos\/crm\/faq/);
  assert.equal(bridgeSource.includes('scalepoint-ventures.com/en/privacy'), true);
  assert.match(bridgeSource, /isNativeLoginFooterNode/);
  assert.match(bridgeSource, /:not\(#spv-native-login-footer\)/);
  assert.equal(ctx.dom.legacy.getAttribute('data-spv-hide-login-chrome'), 'true');
  const again = ctx.sandbox.SPVNative.applyNativeLoginFooter();
  assert.equal(again.visible, true);
  assert.equal(footer.hidden, false);
  assert.equal(footer.getAttribute('data-spv-hide-login-chrome'), null);
  assert.equal(ctx.document.documentElement.classList.contains('spv-login-screen'), true);
  assert.equal(ctx.dom.password.style['min-height'], '44px');
  assert.equal(ctx.dom.reveal.style['min-width'], '44px');
  assert.equal(ctx.dom.reveal.style.height, '44px');
});

test('German login footer keeps Datenschutz AGB Support visible', () => {
  const ctx = loadStack('https://crm.scalepoint-ventures.com/welcome', 'de');
  ctx.sandbox.SPVAppPreferences.applyLocale('de');
  const result = ctx.sandbox.SPVNative.applyNativeLoginFooter();
  const footer = ctx.document.getElementById('spv-native-login-footer');
  assert.equal(result.locale, 'de');
  assert.match(footer.getAttribute('data-spv-footer'), /Datenschutz/);
  assert.match(footer.getAttribute('data-spv-footer'), /AGB/);
  assert.equal(footer.hidden, false);
});

test('profile account panel exposes language, logout, and legal actions', async () => {
  const store = new Map();
  const ctx = loadStack('https://acme.crm.scalepoint-ventures.com/settings/profile', 'en', store);
  const shown = ctx.sandbox.SPVNativeWorkspace.renderAccountPanel();
  const panel = ctx.document.getElementById('spv-native-account-panel');
  assert.equal(shown.visible, true);
  assert.equal(panel.hidden, false);
  assert.match(panel.getAttribute('data-spv-account-markup'), /Account/);
  assert.match(panel.getAttribute('data-spv-account-markup'), /Deutsch/);
  assert.match(panel.getAttribute('data-spv-account-markup'), /English/);
  assert.match(panel.getAttribute('data-spv-account-markup'), /Sign out/);
  assert.match(panel.getAttribute('data-spv-account-markup'), /Delete account/);
  assert.match(panel.getAttribute('data-spv-account-markup'), /account-deletion/);
  assert.match(workspaceSource, /https:\/\/crm\.scalepoint-ventures\.com\/account-deletion/);

  await ctx.sandbox.SPVNativeWorkspace.setLocale('de');
  assert.equal(store.get('spv.locale'), 'de');
  assert.equal(ctx.sandbox.SPVAppPreferences.detectLocale(), 'de');
  const german = ctx.sandbox.SPVNativeWorkspace.renderAccountPanel();
  assert.equal(german.locale, 'de');
  assert.match(panel.getAttribute('data-spv-account-markup'), /Konto/);
  assert.match(panel.getAttribute('data-spv-account-markup'), /Abmelden/);
  assert.match(panel.getAttribute('data-spv-account-markup'), /Konto löschen/);

  store.set('spv.lastWorkspaceSubdomain', 'acme');
  const logout = await ctx.sandbox.SPVNativeWorkspace.signOut();
  assert.equal(logout.ok, true);
  assert.equal(logout.method, 'session-cleared');
  assert.equal(store.has('spv.lastWorkspaceSubdomain'), false);
  assert.equal(ctx.sandbox.localStorage.getItem('tokenPair'), null);
  assert.equal(ctx.sandbox.location.replaced, 'https://crm.scalepoint-ventures.com');
});

test('persisted locale stays the source of truth for bottom-nav labels', async () => {
  const store = new Map([['spv.locale', 'de']]);
  const ctx = loadStack('https://acme.crm.scalepoint-ventures.com/objects/people', 'en', store);
  await ctx.sandbox.SPVAppPreferences.start();
  assert.equal(ctx.sandbox.SPVAppPreferences.detectLocale(), 'de');
  assert.equal(ctx.document.documentElement.lang, 'de');
  ctx.document.documentElement.lang = 'en';
  await ctx.sandbox.SPVAppPreferences.captureCurrentContext();
  assert.equal(store.get('spv.locale'), 'de');
  assert.equal(ctx.sandbox.SPVBottomNav.locale(), 'de');
  const rendered = ctx.sandbox.SPVBottomNav.render();
  assert.equal(rendered.locale, 'de');
  const nav = ctx.document.getElementById('spv-native-bottom-nav');
  assert.equal(nav.children[1].querySelector('.spv-nav-label').textContent, 'Kontakte');
  assert.equal(nav.children[3].querySelector('.spv-nav-label').textContent, 'Profil');
  assert.match(navSource, /104px \+ env\(safe-area-inset-bottom/);
});

test('post-login mobile landing dismisses the sidebar and routes into deals', () => {
  const ctx = loadStack('https://acme.crm.scalepoint-ventures.com/', 'en');
  assert.equal(ctx.sandbox.SPVNativeWorkspace.shouldLandInWorkspace(), true);
  const dismissed = ctx.sandbox.SPVNativeWorkspace.dismissDesktopSidebar();
  assert.equal(typeof dismissed.dismissed, 'boolean');
  const landed = ctx.sandbox.SPVNativeWorkspace.landInWorkspace({ navigate: false, force: true });
  assert.equal(landed.landed, true);
  assert.equal(landed.url, 'https://acme.crm.scalepoint-ventures.com/objects/opportunities');
});

test('android mipmap launcher icons use density sizes and #0A1628 background', () => {
  const expected = {
    'mipmap-mdpi': 48,
    'mipmap-hdpi': 72,
    'mipmap-xhdpi': 96,
    'mipmap-xxhdpi': 144,
    'mipmap-xxxhdpi': 192,
  };
  for (const [bucket, size] of Object.entries(expected)) {
    const launcher = pngSize(join(root, 'android/app/src/main/res', bucket, 'ic_launcher.png'));
    const round = pngSize(join(root, 'android/app/src/main/res', bucket, 'ic_launcher_round.png'));
    assert.deepEqual(launcher, { width: size, height: size }, bucket);
    assert.deepEqual(round, { width: size, height: size }, `${bucket} round`);
    assert.notEqual(launcher.width, 1024);
  }
  const background = readFileSync(join(root, 'android/app/src/main/res/values/ic_launcher_background.xml'), 'utf8');
  const drawable = readFileSync(join(root, 'android/app/src/main/res/drawable/ic_launcher_background.xml'), 'utf8');
  assert.match(background, /#0A1628/);
  assert.match(drawable, /#0A1628/);
  assert.equal(background.includes('#111E32'), false);
});

test('in-app review helper recognizes won deals and signed documents without launch prompts', async () => {
  const sandbox = {
    console,
    URL,
    Promise,
    Date,
    navigator: { userAgent: 'GrowthOSCRMNative/1.0' },
    document: undefined,
    location: { pathname: '/objects/opportunities' },
    Capacitor: {
      isNativePlatform: () => true,
      Plugins: {
        Preferences: createPreferences(),
        InAppReview: { requestReview: async () => {} },
      },
    },
    addEventListener() {},
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.runInNewContext(reviewSource, sandbox, { filename: 'in-app-review.js' });
  assert.equal(
    sandbox.SPVInAppReview.recognizePositiveMilestone({
      text: 'Stage Won',
      path: '/objects/opportunities',
      kind: 'deal',
    }),
    'deal-completed',
  );
  assert.equal(
    sandbox.SPVInAppReview.recognizePositiveMilestone({
      text: 'Document signed',
      path: '/documents',
      kind: 'document',
    }),
    'document-signed',
  );
  const launch = await sandbox.SPVInAppReview.considerRecognizedMilestone({
    text: 'Won',
    path: '/objects/opportunities',
    kind: 'deal',
  });
  assert.equal(launch.prompted, false);
  assert.equal(launch.reason, 'launch');
  assert.match(reviewSource, /spv:positive-milestone/);
  assert.match(reviewSource, /observePositiveMilestones/);
});
