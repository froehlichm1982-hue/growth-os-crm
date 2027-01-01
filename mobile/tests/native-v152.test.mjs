import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const workspaceSource = readFileSync(join(root, 'www/js/native-workspace.js'), 'utf8');
const cssSource = readFileSync(join(root, 'www/css/native-mode.css'), 'utf8');
const pbxSource = readFileSync(join(root, 'ios/App/App.xcodeproj/project.pbxproj'), 'utf8');
const plistSource = readFileSync(join(root, 'ios/App/App/Info.plist'), 'utf8');
const gradleSource = readFileSync(join(root, 'android/app/build.gradle'), 'utf8');

function makeNode(tag, attrs = {}, text = '') {
  const attributes = new Map(Object.entries(attrs));
  const node = {
    tagName: tag.toUpperCase(),
    nodeType: 1,
    id: attrs.id || '',
    className: attrs.class || '',
    hidden: false,
    textContent: text,
    children: [],
    parentElement: null,
    parentNode: null,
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
      child.parentNode = this;
      child.parentElement = this;
      this.children.push(child);
      return child;
    },
    querySelectorAll(sel) {
      const out = [];
      const parts = sel.split(',').map((s) => s.trim()).filter(Boolean);
      const matchOne = (el, s) => {
        if (/^[a-z]+$/i.test(s)) return el.tagName === s.toUpperCase();
        if (s.includes('navigation-drawer') || s.includes('NavigationDrawer')) {
          return String(el.id).includes('navigation-drawer') ||
            String(el.className).includes('NavigationDrawer') ||
            String(el.getAttribute('data-testid') || '').includes('navigation-drawer');
        }
        return false;
      };
      const walk = (cur) => {
        for (const c of cur.children) {
          if (parts.some((p) => matchOne(c, p))) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    },
    addEventListener() {},
  };
  return node;
}

function buildWorkspaceSandbox({ width = 820, pathname = '/object/opportunity/deal-1', lang = 'de', native = true } = {}) {
  const docEl = makeNode('html');
  docEl.clientWidth = width;
  const body = makeNode('body');
  docEl.appendChild(body);
  const document = {
    documentElement: docEl,
    body,
    head: docEl,
    getElementById(id) {
      const walk = (cur) => {
        if (cur.id === id) return cur;
        for (const c of cur.children) {
          const hit = walk(c);
          if (hit) return hit;
        }
        return null;
      };
      return walk(docEl);
    },
    createElement(tag) { return makeNode(tag); },
    querySelectorAll(sel) { return docEl.querySelectorAll(sel); },
    addEventListener() {},
  };
  let currentLang = lang;
  const sandbox = {
    URL,
    URLSearchParams,
    setTimeout,
    clearTimeout,
    innerWidth: width,
    document,
    location: {
      href: 'https://review.crm.scalepoint-ventures.com' + pathname,
      hostname: 'review.crm.scalepoint-ventures.com',
      pathname,
      origin: 'https://review.crm.scalepoint-ventures.com',
    },
    navigator: { userAgent: native ? 'GrowthOSCRMNative/1.0' : 'Mozilla/5.0', language: lang === 'de' ? 'de-DE' : 'en-US' },
    Capacitor: { isNativePlatform: () => native, Plugins: {} },
    SPVAppPreferences: { detectLocale: () => currentLang },
    addEventListener() {},
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.runInNewContext(workspaceSource, sandbox);
  return { sandbox, body, docEl, setLang: (l) => { currentLang = l; } };
}

test('v1.5.2 Point 1: deep 5-hop Twenty empty field placeholders become Nicht gesetzt (DE) / Not set (EN)', () => {
  const { sandbox, body, setLang } = buildWorkspaceSandbox({ width: 820, pathname: '/object/opportunity/deal-1', lang: 'de' });
  const widget = makeNode('div', { 'data-testid': 'record-fields-widget' });

  // Build realistic 5-hop nested Twenty field row: Abschlussdatum -> Close date
  const makeRow = (labelTxt, valueTxt) => {
    const row = makeNode('div');
    const left = makeNode('div');
    const leftInner = makeNode('div');
    leftInner.appendChild(makeNode('span', {}, labelTxt));
    left.appendChild(leftInner);
    const right1 = makeNode('div');
    const right2 = makeNode('div');
    const right3 = makeNode('div');
    const right4 = makeNode('div');
    const valLeaf = makeNode('div', {}, valueTxt);
    right4.appendChild(valLeaf);
    right3.appendChild(right4);
    right2.appendChild(right3);
    right1.appendChild(right2);
    row.appendChild(left);
    row.appendChild(right1);
    return { row, valLeaf };
  };

  const closeDate = makeRow('Abschlussdatum', 'Close date');
  const owner = makeRow('Verantwortlich', 'Owner');
  const poc = makeRow('Ansprechpartner', 'Point of Contact');
  const relations = makeRow('Relations', 'Relations');
  widget.appendChild(closeDate.row);
  widget.appendChild(owner.row);
  widget.appendChild(poc.row);
  widget.appendChild(relations.row);
  body.appendChild(widget);

  const deRes = sandbox.SPVNativeWorkspace.applyEmptyFieldCleanup();
  assert.equal(deRes.cleaned, 4);
  assert.equal(closeDate.valLeaf.textContent, 'Nicht gesetzt');
  assert.equal(owner.valLeaf.textContent, 'Nicht gesetzt');
  assert.equal(poc.valLeaf.textContent, 'Nicht gesetzt');
  assert.equal(relations.valLeaf.textContent, 'Nicht gesetzt');

  // Switching locale to EN updates already-marked empty fields to "Not set"
  setLang('en');
  const enRes = sandbox.SPVNativeWorkspace.applyEmptyFieldCleanup();
  assert.equal(enRes.cleaned, 4);
  assert.equal(closeDate.valLeaf.textContent, 'Not set');
  assert.equal(owner.valLeaf.textContent, 'Not set');
  assert.equal(poc.valLeaf.textContent, 'Not set');
  assert.equal(relations.valLeaf.textContent, 'Not set');
});

test('v1.5.2 Points 2 & 3: iPad portrait (820x1180) and landscape (1180x820) dismiss desktop sidebar and use mobile layout', () => {
  for (const width of [390, 820, 1180]) {
    const { sandbox, body, docEl } = buildWorkspaceSandbox({ width, pathname: '/objects/opportunities', lang: 'en', native: true });
    const drawer = makeNode('aside', { class: 'NavigationDrawer', 'data-testid': 'navigation-drawer' });
    drawer.appendChild(makeNode('span', {}, 'Untitled list'));
    body.appendChild(drawer);

    const res = sandbox.SPVNativeWorkspace.dismissDesktopSidebar();
    assert.equal(res.dismissed, true, `expected sidebar dismissed at width ${width}`);
    assert.equal(drawer.getAttribute('data-spv-mobile-sidebar'), 'true');
    assert.equal(docEl.classList.contains('spv-mobile-sidebar-dismissed'), true);
  }
  assert.match(cssSource, /@media \(max-width: 1400px\)/);
  assert.match(cssSource, /grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
});

test('v1.5.2 Point 6: iOS 1.5.2 build 1 and Android 1.5.2 versions are synced', () => {
  assert.match(pbxSource, /MARKETING_VERSION = 1\.5\.2;/);
  assert.match(pbxSource, /CURRENT_PROJECT_VERSION = 1;/);
  assert.match(plistSource, /<string>1\.5\.2<\/string>/);
  assert.match(gradleSource, /versionName "1\.5\.2"/);
});
