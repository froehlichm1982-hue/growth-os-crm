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

function matchesSelector(node, selector) {
  const parts = String(selector)
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  return parts.some((part) => matchesSingle(node, part));
}

function matchesSingle(node, selector) {
  if (!node || !node.tagName) return false;
  if (selector === 'aside') return node.tagName === 'ASIDE';
  if (selector === 'a') return node.tagName === 'A';
  if (selector === 'button') return node.tagName === 'BUTTON';
  if (selector === "[role='button']") return node.getAttribute('role') === 'button';
  if (selector === "[role='menuitem']") return node.getAttribute('role') === 'menuitem';
  if (selector === "[role='dialog']") return node.getAttribute('role') === 'dialog';
  if (selector === "[aria-modal='true']") return node.getAttribute('aria-modal') === 'true';
  if (selector === "[data-spv-mobile-sidebar='true']") {
    return node.getAttribute('data-spv-mobile-sidebar') === 'true';
  }
  if (selector === "[id^='spv-']") return String(node.id || '').startsWith('spv-');
  if (selector === '#navigation-drawer-input:checked') {
    return node.id === 'navigation-drawer-input' && node.checked;
  }
  if (selector === 'button[aria-label]') {
    return node.tagName === 'BUTTON' && node.getAttribute('aria-label') != null;
  }
  if (selector === "[role='button'][aria-label]") {
    return node.getAttribute('role') === 'button' && node.getAttribute('aria-label') != null;
  }
  if (selector === "button[aria-expanded='true']") {
    return node.tagName === 'BUTTON' && node.getAttribute('aria-expanded') === 'true';
  }
  if (selector === "[id*='navigation-drawer']") {
    return String(node.id || '').includes('navigation-drawer');
  }
  if (selector === "[class*='NavigationDrawer']") {
    return String(node.className || '').includes('NavigationDrawer');
  }
  const navAria = selector.match(/^nav\[aria-label\*='([^']+)' i\]$/);
  if (navAria) {
    if (node.tagName !== 'NAV') return false;
    return String(node.getAttribute('aria-label') || '')
      .toLowerCase()
      .includes(navAria[1].toLowerCase());
  }
  return false;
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
      style: {
        display: '',
        setProperty(name, value) {
          this[name] = value;
        },
      },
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
        this.attributes = Object.keys(this.attrs).map((attrName) => ({
          name: attrName,
          value: this.attrs[attrName],
        }));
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
      getBoundingClientRect() {
        return {
          width: node.offsetWidth,
          height: node.offsetHeight,
        };
      },
      closest(selector) {
        let current = node;
        while (current) {
          if (selector.startsWith('#') && current.id === selector.slice(1)) return current;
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
        if (selector === 'a[data-spv-tab]') {
          return all.filter((item) => item.attrs && item.attrs['data-spv-tab']);
        }
        if (selector === '.spv-nav-label') {
          return all.filter((item) => item.className === 'spv-nav-label');
        }
        return all.filter((item) => matchesSelector(item, selector));
      },
    };
    Object.defineProperty(node, 'innerHTML', {
      get() {
        return node._html || '';
      },
      set(value) {
        node._html = String(value);
        node.children = [];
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
  const sidebar = createNode('nav');
  sidebar.setAttribute('aria-label', 'Navigation');
  const collapse = createNode('button');
  collapse.setAttribute('aria-label', 'Close navigation');
  collapse.textContent = 'Close navigation';
  sidebar.appendChild(collapse);
  body.appendChild(sidebar);

  const hiddenLogout = createNode('button');
  hiddenLogout.setAttribute('aria-label', 'Sign out');
  hiddenLogout.textContent = 'Sign out';
  hiddenLogout.offsetWidth = 0;
  hiddenLogout.offsetHeight = 0;
  body.appendChild(hiddenLogout);

  const accountPanel = createNode('section');
  accountPanel.id = 'spv-native-account-panel';
  accountPanel.setAttribute('id', 'spv-native-account-panel');
  accountPanel.setAttribute('aria-label', lang === 'de' ? 'Konto' : 'Account');
  body.appendChild(accountPanel);

  const loginFooter = createNode('nav');
  loginFooter.id = 'spv-native-login-footer';
  loginFooter.setAttribute('id', 'spv-native-login-footer');
  loginFooter.setAttribute('aria-label', lang === 'de' ? 'Rechtliches' : 'Legal');
  loginFooter.setAttribute('data-spv-footer', 'Privacy');
  body.appendChild(loginFooter);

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
        return;
      }
      cookieValue = cookieValue ? `${cookieValue}; ${pair}` : pair;
    },
    getElementById(id) {
      return elements.get(id) || null;
    },
    createElement: createNode,
    querySelector(selector) {
      return document.querySelectorAll(selector)[0] || null;
    },
    querySelectorAll(selector) {
      const all = [documentElement, body, ...nodes];
      return all.filter((item) => matchesSelector(item, selector));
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
    sidebar,
    hiddenLogout,
    accountPanel,
    loginFooter,
    cookieWrites,
  };
}

function loadStack(href, lang = 'en', store = new Map()) {
  const Preferences = createPreferences(store);
  const fetchCalls = [];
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
    KeyboardEvent: class {
      constructor(type, init) {
        this.type = type;
        this.key = init && init.key;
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
    getComputedStyle() {
      return { display: 'flex', visibility: 'visible', opacity: '1' };
    },
    MutationObserver: class {
      observe() {}
    },
    fetch: async (url, init) => {
      fetchCalls.push({ url, init });
      return { ok: true };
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
  return { sandbox, document: dom.document, Preferences, store, dom, fetchCalls };
}

function assertBottomNavVisible(ctx, expectedLabel) {
  const nav = ctx.document.getElementById('spv-native-bottom-nav');
  assert.ok(nav, 'native bottom nav should exist');
  assert.equal(nav.hidden, false);
  assert.equal(nav.getAttribute('aria-label'), expectedLabel);
  assert.equal(nav.getAttribute('data-spv-mobile-sidebar'), null);
  assert.notEqual(nav.style.display, 'none');
}

test('dismissDesktopSidebar keeps the German App-Navigation bottom bar visible', () => {
  const ctx = loadStack('https://acme.crm.scalepoint-ventures.com/objects/opportunities', 'de');
  ctx.sandbox.SPVBottomNav.render();
  const nav = ctx.document.getElementById('spv-native-bottom-nav');
  nav.setAttribute('aria-label', 'App-Navigation');
  const dismissed = ctx.sandbox.SPVNativeWorkspace.dismissDesktopSidebar();
  assert.equal(dismissed.dismissed, true);
  assertBottomNavVisible(ctx, 'App-Navigation');
  assert.equal(ctx.dom.sidebar.getAttribute('data-spv-mobile-sidebar'), 'true');
  assert.equal(ctx.dom.accountPanel.getAttribute('data-spv-mobile-sidebar'), null);
  assert.equal(ctx.dom.loginFooter.getAttribute('data-spv-mobile-sidebar'), null);
});

test('dismissDesktopSidebar keeps the English App navigation bottom bar visible', () => {
  const ctx = loadStack('https://acme.crm.scalepoint-ventures.com/objects/people', 'en');
  ctx.sandbox.SPVBottomNav.render();
  const nav = ctx.document.getElementById('spv-native-bottom-nav');
  nav.setAttribute('aria-label', 'App navigation');
  const dismissed = ctx.sandbox.SPVNativeWorkspace.dismissDesktopSidebar();
  assert.equal(dismissed.dismissed, true);
  assertBottomNavVisible(ctx, 'App navigation');
  assert.equal(ctx.dom.sidebar.getAttribute('data-spv-mobile-sidebar'), 'true');
  assert.equal(ctx.document.documentElement.classList.contains('spv-mobile-sidebar-dismissed'), true);
});

test('sign out clears workspace preference, auth storage, cookies, and returns to the login origin', async () => {
  const store = new Map([['spv.lastWorkspaceSubdomain', 'acme']]);
  const ctx = loadStack('https://acme.crm.scalepoint-ventures.com/settings/profile', 'en', store);
  const result = await ctx.sandbox.SPVNativeWorkspace.signOut();
  assert.equal(result.ok, true);
  assert.equal(result.method, 'session-cleared');
  assert.equal(store.has('spv.lastWorkspaceSubdomain'), false);
  assert.equal(ctx.sandbox.localStorage.getItem('tokenPair'), null);
  assert.equal(ctx.sandbox.localStorage.getItem('tokenPairState'), null);
  assert.equal(ctx.sandbox.localStorage.getItem('isCookieAuthActiveState'), null);
  assert.equal(ctx.sandbox.localStorage.getItem('spv.lastWorkspaceSubdomain'), null);
  assert.equal(ctx.sandbox.localStorage.getItem('currentWorkspaceState'), null);
  assert.equal(ctx.sandbox.localStorage.getItem('theme'), 'light');
  assert.equal(ctx.sandbox.sessionStorage.length, 0);
  assert.equal(ctx.dom.hiddenLogout._clicked, undefined);
  assert.equal(
    ctx.dom.cookieWrites.some((entry) => entry.startsWith('tokenPair=') && /domain=\.crm\.scalepoint-ventures\.com/.test(entry)),
    true,
  );
  assert.equal(
    ctx.dom.cookieWrites.some((entry) => entry.startsWith('tokenPair=') && /domain=acme\.crm\.scalepoint-ventures\.com/.test(entry)),
    true,
  );
  assert.equal(ctx.fetchCalls.length > 0, true);
  assert.equal(ctx.fetchCalls[0].url, 'https://acme.crm.scalepoint-ventures.com/metadata');
  assert.match(String(ctx.fetchCalls[0].init.body), /signOut/);
  assert.equal(ctx.sandbox.location.replaced, 'https://crm.scalepoint-ventures.com');
});

test('German Abmelden uses the same session-clearing sign-out path', async () => {
  const store = new Map([['spv.lastWorkspaceSubdomain', 'acme']]);
  const ctx = loadStack('https://acme.crm.scalepoint-ventures.com/settings/profile', 'de', store);
  ctx.sandbox.SPVNativeWorkspace.renderAccountPanel();
  const panel = ctx.document.getElementById('spv-native-account-panel');
  assert.match(panel.getAttribute('data-spv-account-markup'), /Abmelden/);
  const result = await ctx.sandbox.SPVNativeWorkspace.signOut();
  assert.equal(result.method, 'session-cleared');
  assert.equal(store.has('spv.lastWorkspaceSubdomain'), false);
  assert.equal(ctx.sandbox.location.replaced, 'https://crm.scalepoint-ventures.com');
});
