import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(join(root, 'www/css/native-mode.css'), 'utf8');
const html = readFileSync(join(root, 'www/index.html'), 'utf8');
const shellSource = readFileSync(join(root, 'www/js/shell.js'), 'utf8');
const bridgeSource = readFileSync(join(root, 'www/js/native-bridge.js'), 'utf8');
const prefsSource = readFileSync(join(root, 'www/js/app-preferences.js'), 'utf8');
const workspaceSource = readFileSync(join(root, 'www/js/native-workspace.js'), 'utf8');
const billingSource = readFileSync(join(root, 'www/js/billing-bridge.js'), 'utf8');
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
        node.childNodes.push(child);
        if (child.id) elements.set(child.id, child);
        return child;
      },
      addEventListener(type, handler) {
        node._listeners = node._listeners || {};
        node._listeners[type] = node._listeners[type] || [];
        node._listeners[type].push(handler);
      },
      click() {
        node._clicked = true;
        const event = { preventDefault() {}, stopPropagation() {}, target: node };
        for (const handler of node._listeners?.click || []) handler(event);
      },
      closest(selector) {
        let current = node;
        while (current) {
          if (selector.startsWith('#') && current.id === selector.slice(1)) return current;
          if (selector === '[data-spv-account]' && current.attrs?.['data-spv-account']) return current;
          if (selector === '[data-spv-quick]' && current.attrs?.['data-spv-quick']) return current;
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
        if (selector.startsWith('#')) return all.filter((item) => item.id === selector.slice(1));
        if (selector === '.rdg-row') return all.filter((item) => item.className === 'rdg-row');
        if (selector === 'tr') return all.filter((item) => item.tagName === 'TR');
        if (selector === "[role='row']") return all.filter((item) => item.getAttribute('role') === 'row');
        if (selector === 'span') return all.filter((item) => item.tagName === 'SPAN');
        if (selector === 'div') return all.filter((item) => item.tagName === 'DIV');
        if (selector === 'a[href^=\'tel:\']') return all.filter((item) => String(item.href || '').startsWith('tel:'));
        if (selector === 'a[href^=\'mailto:\']') return all.filter((item) => String(item.href || '').startsWith('mailto:'));
        if (selector === 'a') return all.filter((item) => item.tagName === 'A');
        if (selector === 'button, a, [role=\'button\'], [role=\'tab\']') {
          return all.filter((item) => item.tagName === 'BUTTON' || item.tagName === 'A');
        }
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
        this.replaced = String(next);
      },
    },
  };
}

function loadStack(href, lang = 'en', store = new Map(), extras = {}) {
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
        Object.assign(this, init || {});
      }
    },
    navigator: {
      userAgent: 'GrowthOSCRMNative/1.0',
      language: extras.navigatorLanguage || (lang === 'de' ? 'de-DE' : 'en-US'),
      onLine: extras.onLine !== false,
    },
    location: dom.location,
    document: dom.document,
    localStorage: createStorage(),
    sessionStorage: createStorage(),
    history: { length: 1, pushState() {}, replaceState() {}, back() {} },
    innerWidth: extras.innerWidth || 390,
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
      getPlatform: () => extras.platform || 'android',
      Plugins: { Preferences, ...(extras.plugins || {}) },
      config: extras.capacitorConfig,
    },
    __SPV_PREFS_ALLOW_NON_NATIVE: true,
    __SPV_WORKSPACE_ALLOW_NON_NATIVE: true,
    __SPV_BILLING_ALLOW_NON_NATIVE: true,
    ...extras.sandbox,
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.runInNewContext(billingSource, sandbox, { filename: 'billing-bridge.js' });
  vm.runInNewContext(prefsSource, sandbox, { filename: 'app-preferences.js' });
  vm.runInNewContext(workspaceSource, sandbox, { filename: 'native-workspace.js' });
  vm.runInNewContext(bridgeSource, sandbox, { filename: 'native-bridge.js' });
  return { sandbox, document: dom.document, store, Preferences, createNode: dom.createNode };
}

test('offline overlay follows persisted DE locale even when the shell starts in English', async () => {
  assert.match(html, /id="spv-native-offline-overlay"/);
  assert.match(html, /id="spv-native-offline-retry"/);
  assert.match(css, /#spv-native-offline-overlay button\s*\{[^}]*min-height:\s*44px/);
  assert.match(shellSource, /spv\.locale/);
  const store = new Map([['spv.locale', 'de']]);
  const ctx = loadStack('https://crm.scalepoint-ventures.com/welcome', 'en', store, {
    navigatorLanguage: 'en-US',
    onLine: false,
  });
  await ctx.sandbox.SPVAppPreferences.start();
  ctx.sandbox.SPVNative.setOffline(true);
  const overlay = ctx.document.getElementById('spv-native-offline-overlay');
  assert.equal(overlay.hidden, false);
  assert.match(overlay.innerHTML, /Keine Netzverbindung/);
  assert.match(overlay.innerHTML, /Erneut versuchen/);
  assert.equal(overlay.getAttribute('data-spv-offline-locale'), 'de');
  const retry = overlay.querySelector('#spv-native-offline-retry') || ctx.document.getElementById('spv-native-offline-retry');
  if (retry?.style) {
    assert.equal(retry.style['min-height'] || '44px', '44px');
  }
});

test('offline overlay stays English when the persisted locale is English', async () => {
  const store = new Map([['spv.locale', 'en']]);
  const ctx = loadStack('https://crm.scalepoint-ventures.com/welcome', 'de', store, {
    navigatorLanguage: 'de-DE',
    onLine: false,
  });
  await ctx.sandbox.SPVAppPreferences.start();
  ctx.sandbox.SPVNative.setOffline(true);
  const overlay = ctx.document.getElementById('spv-native-offline-overlay');
  assert.match(overlay.innerHTML, /No network connection/);
  assert.match(overlay.innerHTML, />Retry</);
});

test('login globe localizes heading, Google/Email buttons, and footer', async () => {
  const store = new Map([['spv.locale', 'en']]);
  const ctx = loadStack('https://crm.scalepoint-ventures.com/welcome', 'en', store);
  const heading = ctx.createNode('h1');
  heading.textContent = 'Welcome';
  heading.innerText = 'Welcome';
  const google = ctx.createNode('button');
  google.textContent = 'Continue with Google';
  google.innerText = 'Continue with Google';
  const email = ctx.createNode('button');
  email.textContent = 'Continue with Email';
  email.innerText = 'Continue with Email';
  ctx.document.body.appendChild(heading);
  ctx.document.body.appendChild(google);
  ctx.document.body.appendChild(email);

  await ctx.sandbox.SPVNativeWorkspace.setLocale('de');
  const localized = ctx.sandbox.SPVNative.applyLoginChromeLocalization();
  assert.equal(localized.locale, 'de');
  assert.equal(heading.textContent, 'Willkommen');
  assert.equal(google.textContent, 'Mit Google fortfahren');
  assert.equal(email.textContent, 'Mit E-Mail fortfahren');
  assert.match(ctx.document.getElementById('spv-native-login-footer').innerHTML, /Datenschutz/);

  ctx.sandbox.location.pathname = '/welcome';
  ctx.sandbox.SPVNative.applyNativeLoginFooter();
  assert.equal(ctx.document.documentElement.lang, 'de');
  assert.equal(google.textContent, 'Mit Google fortfahren');
});

test('mobile search, record cards, quick actions, and untitled fallback are present', () => {
  assert.match(css, /#spv-native-search\s*\{[^}]*min-width:\s*44px/);
  assert.match(css, /#spv-native-search\s*\{[^}]*min-height:\s*44px/);
  assert.match(css, /#spv-native-quick-actions button/);
  assert.match(css, /\.rdg-row/);
  assert.match(css, /data-spv-mobile-card/);
  assert.match(workspaceSource, /Unbenannte Aufgabe/);
  assert.match(workspaceSource, /Untitled task/);
  assert.match(workspaceSource, /openQuickSearch/);

  const ctx = loadStack('https://acme.crm.scalepoint-ventures.com/objects/tasks', 'de');
  const row = ctx.createNode('div');
  row.className = 'rdg-row';
  row.textContent = 'Untitled';
  ctx.document.body.appendChild(row);
  const untitled = ctx.createNode('span');
  untitled.textContent = 'Untitled';
  ctx.document.body.appendChild(untitled);
  const chrome = ctx.sandbox.SPVNativeWorkspace.applyMobileWorkspaceChrome();
  assert.equal(chrome.applied, true);
  const search = ctx.document.getElementById('spv-native-search');
  assert.equal(search.hidden, false);
  assert.equal(search.textContent, 'Suche');
  assert.equal(search.style['min-width'], '44px');
  assert.equal(row.getAttribute('data-spv-mobile-card'), 'true');
  assert.equal(untitled.textContent, 'Unbenannte Aufgabe');

  const detail = loadStack('https://acme.crm.scalepoint-ventures.com/object/person/abc', 'en');
  const phone = detail.createNode('a');
  phone.href = 'tel:+491701234567';
  phone.setAttribute('href', phone.href);
  const mail = detail.createNode('a');
  mail.href = 'mailto:alex@example.com';
  mail.setAttribute('href', mail.href);
  detail.document.body.appendChild(phone);
  detail.document.body.appendChild(mail);
  const actions = detail.sandbox.SPVNativeWorkspace.ensureQuickActions();
  assert.equal(actions.visible, true);
  const bar = detail.document.getElementById('spv-native-quick-actions');
  assert.equal(bar.hidden, false);
  assert.match(bar.innerHTML, /Call/);
  assert.match(bar.innerHTML, /Email/);
  assert.match(bar.innerHTML, /Note/);
});

test('Solo billing card stays hidden without keys and never exposes checkout links', async () => {
  assert.match(billingSource, /REVENUECAT_ANDROID_KEY/);
  assert.match(billingSource, /REVENUECAT_IOS_KEY/);
  assert.match(billingSource, /restorePurchases/);
  assert.equal(billingSource.includes('stripe.com'), false);
  assert.equal(workspaceSource.includes('checkout.stripe.com'), false);

  const hidden = loadStack('https://acme.crm.scalepoint-ventures.com/settings/profile', 'en');
  const hiddenState = hidden.sandbox.SPVNativeWorkspace.soloPlanState();
  assert.equal(hiddenState.visible, false);
  const hiddenPanel = hidden.sandbox.SPVNativeWorkspace.renderAccountPanel();
  assert.equal(hiddenPanel.visible, true);
  assert.equal(String(hidden.document.getElementById('spv-native-account-panel').innerHTML).includes('spv-native-solo-card'), false);

  const solo = loadStack('https://acme.crm.scalepoint-ventures.com/settings/profile', 'de', new Map(), {
    sandbox: { SPV_REVENUECAT_ANDROID_KEY: 'rc_public_android_test' },
    plugins: {
      Purchases: {
        configure: async () => {},
        getOfferings: async () => ({ current: null }),
        restorePurchases: async () => ({ ok: true }),
      },
    },
  });
  await solo.sandbox.SPVBillingBridge.start();
  solo.sandbox.__SPV_ACCOUNT_KIND = 'solo';
  const soloState = solo.sandbox.SPVNativeWorkspace.soloPlanState();
  assert.equal(soloState.visible, true);
  assert.equal(soloState.mode, 'solo');
  solo.sandbox.SPVNativeWorkspace.renderAccountPanel();
  const markup = solo.document.getElementById('spv-native-account-panel').getAttribute('data-spv-account-markup');
  assert.match(markup, /Solo-Plan/);
  assert.match(markup, /Käufe wiederherstellen/);
  assert.match(markup, /spv_crm_solo_monthly/);
  assert.equal(markup.includes('stripe'), false);

  solo.sandbox.__SPV_ACCOUNT_KIND = 'team';
  solo.sandbox.SPVNativeWorkspace.renderAccountPanel();
  const teamMarkup = solo.document.getElementById('spv-native-account-panel').getAttribute('data-spv-account-markup');
  assert.match(teamMarkup, /Vom Unternehmensadministrator im Web verwaltet/);
  assert.equal(teamMarkup.includes('solo-monthly'), false);
});

test('v1.4.0 keeps P0 sidebar exclusion, cookie wipe, and version bumps', () => {
  assert.match(workspaceSource, /#spv-native-bottom-nav/);
  assert.match(workspaceSource, /id\.indexOf\("spv-"\) === 0/);
  assert.match(workspaceSource, /GrowthOsSession/);
  const applied = spawnSync(process.execPath, [applyNative], {
    cwd: root,
    encoding: 'utf8',
  });
  assert.equal(applied.status, 0, applied.stderr || applied.stdout);
  assert.equal(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version, '1.4.0');
  assert.match(readFileSync(join(root, 'android/app/build.gradle'), 'utf8'), /versionName "1\.4\.0"/);
  assert.match(readFileSync(join(root, 'ios/App/App/Info.plist'), 'utf8'), /<string>1\.4\.0<\/string>/);
  assert.match(readFileSync(join(root, 'ios/App/App.xcodeproj/project.pbxproj'), 'utf8'), /MARKETING_VERSION = 1\.4\.0;/);
  const mainActivity = readFileSync(join(root, 'android/app/src/main/java/com/scalepointventures/crm/MainActivity.java'), 'utf8');
  assert.match(mainActivity, /onReceivedError/);
  assert.match(mainActivity, /GrowthOsSession/);
  assert.match(mainActivity, /spv-native-mode-css|native-mode|SPV_REVENUECAT_ANDROID_KEY/);
});
