import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const workspaceSource = readFileSync(join(root, 'www/js/native-workspace.js'), 'utf8');
const bridgeSource = readFileSync(join(root, 'www/js/native-bridge.js'), 'utf8');
const ssoSource = readFileSync(join(root, 'www/js/mobile-sso.js'), 'utf8');
const cssSource = readFileSync(join(root, 'www/css/native-mode.css'), 'utf8');
const enListing = readFileSync(join(root, 'store-metadata/en/listing.md'), 'utf8');
const deListing = readFileSync(join(root, 'store-metadata/de/listing.md'), 'utf8');
const swiftSource = readFileSync(join(root, 'ios/App/App/GrowthOsBridgeViewController.swift'), 'utf8');
const manifestSource = readFileSync(join(root, 'android/app/src/main/AndroidManifest.xml'), 'utf8');
const pbxSource = readFileSync(join(root, 'ios/App/App.xcodeproj/project.pbxproj'), 'utf8');

function makeNode(tag, attrs = {}, text = '') {
  const attributes = new Map(Object.entries(attrs));
  const listeners = new Map();
  const node = {
    tagName: tag.toUpperCase(),
    nodeType: 1,
    id: attrs.id || '',
    className: attrs.class || '',
    href: attrs.href || '',
    type: attrs.type || '',
    hidden: false,
    textContent: text,
    innerText: text,
    innerHTML: '',
    children: [],
    childNodes: [],
    parentElement: null,
    parentNode: null,
    nextSibling: null,
    previousSibling: null,
    style: { setProperty(k, v) { this[k] = v; } },
    classList: {
      _set: new Set(),
      add(c) { this._set.add(c); },
      remove(c) { this._set.delete(c); },
      contains(c) { return this._set.has(c); },
    },
    getAttribute(k) { return attributes.has(k) ? attributes.get(k) : null; },
    setAttribute(k, v) {
      attributes.set(k, String(v));
      if (k === 'id') this.id = String(v);
      if (k === 'class') this.className = String(v);
    },
    removeAttribute(k) { attributes.delete(k); },
    appendChild(child) {
      if (child.parentNode && child.parentNode.removeChild) child.parentNode.removeChild(child);
      child.parentNode = this;
      child.parentElement = this;
      const prev = this.children[this.children.length - 1] || null;
      if (prev) prev.nextSibling = child;
      child.previousSibling = prev;
      child.nextSibling = null;
      this.children.push(child);
      this.childNodes.push(child);
      return child;
    },
    insertBefore(child, ref) {
      if (child.parentNode && child.parentNode.removeChild) child.parentNode.removeChild(child);
      const idx = this.children.indexOf(ref);
      if (idx === -1) return this.appendChild(child);
      child.parentNode = this;
      child.parentElement = this;
      this.children.splice(idx, 0, child);
      this.childNodes.splice(idx, 0, child);
      for (let i = 0; i < this.children.length; i++) {
        this.children[i].previousSibling = i > 0 ? this.children[i - 1] : null;
        this.children[i].nextSibling = i < this.children.length - 1 ? this.children[i + 1] : null;
      }
      return child;
    },
    removeChild(child) {
      const idx = this.children.indexOf(child);
      if (idx !== -1) this.children.splice(idx, 1);
      const cIdx = this.childNodes.indexOf(child);
      if (cIdx !== -1) this.childNodes.splice(cIdx, 1);
      child.parentNode = null;
      child.parentElement = null;
      return child;
    },
    addEventListener(type, fn) { listeners.set(type, fn); },
    closest(sel) {
      let cur = this;
      while (cur) {
        if (sel.includes('#spv-native-login-footer') && cur.id === 'spv-native-login-footer') return cur;
        if (sel.includes('#spv-native-login-locale') && cur.id === 'spv-native-login-locale') return cur;
        if (sel.includes('#spv-native-sso-error') && cur.id === 'spv-native-sso-error') return cur;
        cur = cur.parentElement;
      }
      return null;
    },
    querySelectorAll(sel) {
      const out = [];
      const walk = (n) => {
        for (const c of n.children || []) {
          if (matchesSimple(c, sel)) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    },
    querySelector(sel) {
      return this.querySelectorAll(sel)[0] || null;
    },
  };
  return node;
}

function matchesSimple(node, selector) {
  const parts = selector.split(',').map((s) => s.trim());
  return parts.some((p) => {
    if (p === 'button') return node.tagName === 'BUTTON';
    if (p === 'a') return node.tagName === 'A';
    if (p === 'a[href]') return node.tagName === 'A' && Boolean(node.href || node.getAttribute('href'));
    if (p.startsWith("a[href*='") && p.endsWith("']")) {
      const needle = p.slice("a[href*='".length, -2);
      return node.tagName === 'A' && String(node.href || node.getAttribute('href') || '').includes(needle);
    }
    if (p === "[data-testid^='row-id-']") return /^row-id-/i.test(node.getAttribute('data-testid') || '');
    if (p === 'div.table-row' || p === '.table-row') return node.className.split(/\s+/).includes('table-row');
    if (p === 'div.table-cell') return node.className.split(/\s+/).includes('table-cell');
    if (p === 'span' || p === 'div' || p === 'p' || p === 'h1' || p === 'h2' || p === 'h3' || p === 'label' || p === 'section' || p === 'main' || p === 'aside' || p === 'table' || p === 'ul') {
      return node.tagName === p.toUpperCase();
    }
    if (p === "[role='button']") return node.getAttribute('role') === 'button';
    if (p === "a[role='button']") return node.tagName === 'A' && node.getAttribute('role') === 'button';
    return false;
  });
}

test('v1.5.1 P0-1: mobile cards mount inline before table container, filter by object type, deduplicate amount, and support companies', () => {
  const html = makeNode('html');
  const head = makeNode('head');
  const body = makeNode('body');
  const rootDiv = makeNode('div', { id: 'root' });
  const main = makeNode('main');
  const pageHeader = makeNode('div', { class: 'page-header' }, 'Opportunities');
  const tableWrap = makeNode('div', { class: 'RecordTable' });
  const row1 = makeNode('div', { class: 'table-row', 'data-testid': 'row-id-opp-1' });
  const cellTitle = makeNode('div', { class: 'table-cell' }, 'Nordic Cloud Renewal');
  const oppLink = makeNode('a', { href: '/object/opportunity/opp-1' }, 'Nordic Cloud Renewal');
  cellTitle.appendChild(oppLink);
  const cellAmt1 = makeNode('div', { class: 'table-cell' }, '€9.5k');
  const cellAmt2 = makeNode('div', { class: 'table-cell' }, '€9.5k');
  const cellStage = makeNode('div', { class: 'table-cell' }, 'Meeting');
  const cellPerson = makeNode('div', { class: 'table-cell' }, 'Mikko Virtanen');
  cellPerson.appendChild(makeNode('a', { href: '/object/person/per-1' }, 'Mikko Virtanen'));
  row1.appendChild(cellTitle);
  row1.appendChild(cellAmt1);
  row1.appendChild(cellAmt2);
  row1.appendChild(cellStage);
  row1.appendChild(cellPerson);
  tableWrap.appendChild(row1);
  main.appendChild(pageHeader);
  main.appendChild(tableWrap);
  rootDiv.appendChild(main);
  body.appendChild(rootDiv);
  html.appendChild(head);
  html.appendChild(body);

  const doc = {
    documentElement: html,
    head,
    body,
    createElement: (tag) => makeNode(tag),
    getElementById: (id) => {
      let found = null;
      const walk = (n) => {
        if (n.id === id) found = n;
        for (const c of n.children || []) walk(c);
      };
      walk(html);
      return found;
    },
    querySelectorAll: (sel) => html.querySelectorAll(sel),
    querySelector: (sel) => html.querySelector(sel),
    addEventListener() {},
  };

  const sandbox = {
    window: null,
    document: doc,
    location: { href: 'https://review.crm.scalepoint-ventures.com/objects/opportunities', pathname: '/objects/opportunities', hostname: 'review.crm.scalepoint-ventures.com', origin: 'https://review.crm.scalepoint-ventures.com' },
    navigator: { userAgent: 'GrowthOSCRMNative/1.0', language: 'de-DE' },
    innerWidth: 390,
    Capacitor: { isNativePlatform: () => true, Plugins: {} },
    localStorage: { getItem: () => null, setItem() {} },
    URL,
    setTimeout,
    clearTimeout,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.runInNewContext(workspaceSource, sandbox);

  const res = sandbox.SPVNativeWorkspace.applyMobileRecordCards();
  assert.equal(res.records, 1, 'person link inside deal row must not become a separate deal card');
  const host = doc.getElementById('spv-native-mobile-cards');
  assert.ok(host, 'mobile cards host exists');
  assert.equal(host.parentNode, main, 'host mounts inside main directly before RecordTable, not on document.body');
  assert.equal(host.nextSibling, tableWrap);
  const amountSpans = host.innerHTML.match(/<span class='spv-mobile-card-amount'>[^<]*€9\.5k[^<]*<\/span>/g) || [];
  assert.equal(amountSpans.length, 1, 'amount rendered only once');
  assert.doesNotMatch(host.innerHTML, /<span class='spv-mobile-card-subtitle'>[^<]*€9\.5k/, 'amount not duplicated in subtitle');
  assert.match(host.innerHTML, /data-spv-stage-chip='true'/, 'deal card has stage chip');
  assert.match(cssSource, /spv-mobile-cards-active \[data-spv-mobile-source="true"\][\s\S]*display:\s*none\s*!important/);

  // Verify /objects/companies route is supported
  sandbox.location.href = 'https://review.crm.scalepoint-ventures.com/objects/companies';
  sandbox.location.pathname = '/objects/companies';
  const compRow = makeNode('div', { class: 'table-row', 'data-testid': 'row-id-comp-1' });
  compRow.appendChild(makeNode('a', { href: '/object/company/comp-1' }, 'Nordic Cloud Oy'));
  tableWrap.children = [compRow];
  tableWrap.childNodes = [compRow];
  compRow.parentNode = tableWrap;
  compRow.parentElement = tableWrap;
  const compRes = sandbox.SPVNativeWorkspace.applyMobileRecordCards();
  assert.equal(compRes.records, 1);
  assert.equal(host.hidden, false, 'companies route shows mobile cards');
});

test('v1.5.1 P0-2, P1-4, P1-7 & Point 10: login contrast, DE/EN copy, no Growth OS, and Apple button next to Google', () => {
  const html = makeNode('html');
  const head = makeNode('head');
  const body = makeNode('body');
  const form = makeNode('div');
  const h1 = makeNode('h1', {}, 'Jeder Deal, ein klarer Blick.');
  const sub = makeNode('p', {}, 'Melde dich in deinem ScalePoint Growth OS Workspace an.');
  const err = makeNode('p', {}, 'Falsches Passwort.');
  const googleBtn = makeNode('button', {}, 'Mit Google fortfahren');
  const emailBtn = makeNode('button', {}, 'Mit E-Mail fortfahren');
  form.appendChild(h1);
  form.appendChild(sub);
  form.appendChild(err);
  form.appendChild(googleBtn);
  form.appendChild(emailBtn);
  body.appendChild(form);
  html.appendChild(head);
  html.appendChild(body);

  const doc = {
    documentElement: html,
    head,
    body,
    readyState: 'complete',
    createElement: (tag) => makeNode(tag),
    getElementById: (id) => {
      let found = null;
      const walk = (n) => {
        if (n.id === id) found = n;
        for (const c of n.children || []) walk(c);
      };
      walk(html);
      return found;
    },
    querySelectorAll: (sel) => html.querySelectorAll(sel),
    querySelector: (sel) => html.querySelector(sel),
    addEventListener() {},
  };

  let currentLang = 'en';
  const sandbox = {
    window: null,
    document: doc,
    location: { href: 'https://app.crm.scalepoint-ventures.com/welcome', pathname: '/welcome', hostname: 'app.crm.scalepoint-ventures.com', origin: 'https://app.crm.scalepoint-ventures.com' },
    navigator: { userAgent: 'GrowthOSCRMNative/1.0', language: 'en-US', onLine: true },
    Capacitor: { isNativePlatform: () => true, Plugins: {} },
    SPVAppPreferences: { detectLocale: () => currentLang },
    MutationObserver: class { observe() {} },
    addEventListener() {},
    URL,
    setTimeout,
    clearTimeout,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.runInNewContext(ssoSource, sandbox);
  vm.runInNewContext(bridgeSource, sandbox);
  sandbox.SPVNative.applyLoginChromeLocalization();
  assert.equal(doc.getElementById('spv-native-apple-signin'), null, 'Apple Sign-In button is off by default');
  // Preserve coverage of the retained Apple button for v1.5.2.
  vm.runInNewContext(ssoSource.replace('var SIWA_ENABLED = false;', 'var SIWA_ENABLED = true;'), sandbox);

  sandbox.SPVNative.applyLoginChromeLocalization();
  assert.equal(h1.textContent, 'Every deal, a clear view.');
  assert.equal(sub.textContent, 'Sign in to your ScalePoint CRM workspace.');
  assert.equal(err.textContent, 'Incorrect password.');
  assert.equal(googleBtn.getAttribute('data-spv-login-btn'), 'primary');
  assert.equal(emailBtn.getAttribute('data-spv-login-btn'), 'secondary');

  const appleBtn = doc.getElementById('spv-native-apple-signin');
  assert.ok(appleBtn, 'Apple Sign-In button injected next to Google');
  assert.equal(appleBtn.previousSibling, googleBtn);
  assert.equal(appleBtn.getAttribute('data-spv-login-btn'), 'apple');
  assert.equal(appleBtn.getAttribute('aria-label'), 'Continue with Apple');

  // Switch to German and re-apply
  currentLang = 'de';
  sandbox.SPVNative.applyLoginChromeLocalization();
  assert.equal(h1.textContent, 'Jeder Deal, ein klarer Blick.');
  assert.equal(sub.textContent, 'Melde dich in deinem ScalePoint CRM Workspace an.');
  assert.equal(err.textContent, 'Falsches Passwort.');
  assert.equal(appleBtn.getAttribute('aria-label'), 'Mit Apple fortfahren');
});

test('v1.5.1 P0-3: empty field cleanup and 404 Tim Apple DOM removal', () => {
  const html = makeNode('html');
  const body = makeNode('body');
  const row = makeNode('div');
  const label = makeNode('span', {}, 'Close date');
  const val = makeNode('span', {}, 'Close date');
  row.appendChild(label);
  row.appendChild(val);
  body.appendChild(row);
  html.appendChild(body);

  const doc = {
    documentElement: html,
    head: makeNode('head'),
    body,
    createElement: (tag) => makeNode(tag),
    getElementById: () => null,
    querySelectorAll: (sel) => html.querySelectorAll(sel),
    querySelector: (sel) => html.querySelector(sel),
    addEventListener() {},
  };

  const sandbox = {
    window: null,
    document: doc,
    location: { href: 'https://review.crm.scalepoint-ventures.com/object/opportunity/1', pathname: '/object/opportunity/1', hostname: 'review.crm.scalepoint-ventures.com', origin: 'https://review.crm.scalepoint-ventures.com' },
    navigator: { userAgent: 'GrowthOSCRMNative/1.0', language: 'de-DE' },
    innerWidth: 390,
    Capacitor: { isNativePlatform: () => true, Plugins: {} },
    localStorage: { getItem: () => null, setItem() {} },
    URL,
    setTimeout,
    clearTimeout,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.runInNewContext(workspaceSource, sandbox);

  // Startup sync already cleaned the initial Close date placeholder
  assert.equal(val.textContent, '—');
  const row2 = makeNode('div');
  row2.appendChild(makeNode('span', {}, 'Owner'));
  const val2 = makeNode('span', {}, 'Owner');
  row2.appendChild(val2);
  body.appendChild(row2);
  const cleaned = sandbox.SPVNativeWorkspace.applyEmptyFieldCleanup();
  assert.equal(cleaned.cleaned, 1);
  assert.equal(val2.textContent, '—');

  // 404 Tim Apple removal
  const demoBg = makeNode('div', {}, 'Tim Apple Phil Schiller All Companies 599');
  const notFoundCard = makeNode('div', {}, 'Seite nicht gefunden');
  body.appendChild(demoBg);
  body.appendChild(notFoundCard);
  body.textContent = 'Tim Apple Phil Schiller Seite nicht gefunden';
  sandbox.location.pathname = '/unknown-route';
  sandbox.location.href = 'https://review.crm.scalepoint-ventures.com/unknown-route';
  const removed = sandbox.SPVNativeWorkspace.cleanNotFoundDemoData();
  assert.equal(removed.removed, 1);
  assert.equal(demoBg.parentNode, null);
  assert.equal(notFoundCard.parentNode, body);
});

test('v1.5.1 P1-4: syncSignedInWorkspaceLocale detects GraphQL UNAUTHENTICATED errors and still applies client locale', async () => {
  const html = makeNode('html');
  const body = makeNode('body');
  const h1 = makeNode('h1', {}, 'Opportunities');
  body.appendChild(h1);
  html.appendChild(body);
  const stored = new Map([
    ['currentWorkspaceMemberState', JSON.stringify({ id: 'mem-1', locale: 'en' })],
    ['isCookieAuthActiveState', 'true'],
  ]);
  let reloaded = false;
  const doc = {
    documentElement: html,
    head: makeNode('head'),
    body,
    createElement: (tag) => makeNode(tag),
    getElementById: () => null,
    querySelectorAll: (sel) => html.querySelectorAll(sel),
    querySelector: (sel) => html.querySelector(sel),
    addEventListener() {},
  };
  const sandbox = {
    window: null,
    document: doc,
    location: { href: 'https://review.crm.scalepoint-ventures.com/objects/opportunities', pathname: '/objects/opportunities', hostname: 'review.crm.scalepoint-ventures.com', origin: 'https://review.crm.scalepoint-ventures.com', reload() { reloaded = true; } },
    navigator: { userAgent: 'GrowthOSCRMNative/1.0', language: 'de-DE' },
    innerWidth: 390,
    Capacitor: { isNativePlatform: () => true, Plugins: {} },
    localStorage: { getItem: (k) => stored.get(k) || null, setItem: (k, v) => stored.set(k, String(v)) },
    fetch: async () => ({
      ok: true,
      json: async () => ({ errors: [{ message: 'Missing authentication token', extensions: { code: 'UNAUTHENTICATED' } }] }),
    }),
    URL,
    setTimeout,
    clearTimeout,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.runInNewContext(workspaceSource, sandbox);

  const res = await sandbox.SPVNativeWorkspace.syncSignedInWorkspaceLocale('de');
  assert.equal(res.synced, false);
  assert.equal(res.reason, 'graphql-error');
  assert.equal(res.clientApplied, true);
  assert.equal(reloaded, false, 'must not reload when GraphQL returned UNAUTHENTICATED');
  assert.equal(h1.textContent, 'Deals', 'Twenty UI localized client-side to German');
  assert.equal(stored.get('locale'), 'de-DE');
});

test('v1.5.1 Point 9 & 10: store listings describe Solo IAP, SIWA native iOS + Android App Links + version 1.5.1 build 3', () => {
  assert.doesNotMatch(enListing, /do not sell subscriptions/i);
  assert.match(enListing, /Solo plan directly as an in-app subscription/i);
  assert.doesNotMatch(deListing, /verkaufen keine Abos/i);
  assert.match(deListing, /Solo-Plan direkt als In-App-Abo/i);

  assert.match(ssoSource, /APPLE_TEAM_ID = "UQQGV9QGJV"/);
  assert.match(ssoSource, /APPLE_KEY_ID = "9L9TSP6Y3M"/);
  assert.match(ssoSource, /parseAppleRedirectReturnUrl/);
  assert.match(swiftSource, /import AuthenticationServices/);
  assert.match(swiftSource, /spvAppleSignIn/);
  assert.doesNotMatch(manifestSource, /android:pathPrefix="\/auth\/apple\/redirect"/);
  assert.match(pbxSource, /MARKETING_VERSION = 1\.5\.1;/);
  assert.match(pbxSource, /CURRENT_PROJECT_VERSION = 3;/);
});
