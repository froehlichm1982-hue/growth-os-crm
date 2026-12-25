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
const workspaceSource = readFileSync(join(root, 'www/js/native-workspace.js'), 'utf8');
const billingSource = readFileSync(join(root, 'www/js/billing-bridge.js'), 'utf8');
const prefsSource = readFileSync(join(root, 'www/js/app-preferences.js'), 'utf8');
const ssoSource = readFileSync(join(root, 'www/js/mobile-sso.js'), 'utf8');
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

function createStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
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
  };
}

function matchesSelector(node, selector) {
  if (!node || node.nodeType !== 1) return false;
  if (selector.includes(',')) {
    return selector.split(',').some((part) => matchesSelector(node, part.trim()));
  }
  if (selector.startsWith('#')) return node.id === selector.slice(1);
  if (selector === 'div.table-row' || selector === '.table-row') {
    return node.tagName === 'DIV' && String(node.className || '').split(/\s+/).includes('table-row');
  }
  if (selector === 'div.table-cell' || selector === '.table-cell') {
    return node.tagName === 'DIV' && String(node.className || '').split(/\s+/).includes('table-cell');
  }
  if (selector === '.rdg-row') return String(node.className || '').split(/\s+/).includes('rdg-row');
  if (selector === '.rdg') return String(node.className || '').split(/\s+/).includes('rdg');
  if (selector === 'tr') return node.tagName === 'TR';
  if (selector === "[role='row']") return node.getAttribute('role') === 'row';
  if (selector === "[role='option']") return node.getAttribute('role') === 'option';
  if (selector === "[role='menuitem']") return node.getAttribute('role') === 'menuitem';
  if (selector === "[role='button']") return node.getAttribute('role') === 'button';
  if (selector === "[role='dialog']") return node.getAttribute('role') === 'dialog';
  if (selector === "[aria-modal='true']") return node.getAttribute('aria-modal') === 'true';
  if (selector === "[data-testid^='row-id-']") {
    return String(node.getAttribute('data-testid') || '').startsWith('row-id-');
  }
  if (selector === '[data-table-row]' || selector === '[data-table-row="true"]') {
    return node.getAttribute('data-table-row') != null;
  }
  if (selector === '[data-record-table-col]') {
    return node.getAttribute('data-record-table-col') != null;
  }
  if (selector === '.record-table-cell-display') {
    return String(node.className || '').split(/\s+/).includes('record-table-cell-display');
  }
  if (selector === '.record-board-card') {
    return String(node.className || '').split(/\s+/).includes('record-board-card');
  }
  if (selector === "[data-click-outside-id='record-board-card']") {
    return node.getAttribute('data-click-outside-id') === 'record-board-card';
  }
  if (selector === "[id^='record-board-card-']") {
    return String(node.id || '').startsWith('record-board-card-');
  }
  if (selector === '[data-selectable-id]') {
    return node.getAttribute('data-selectable-id') != null;
  }
  if (selector === "[data-testid*='record-card']") {
    return String(node.getAttribute('data-testid') || '').includes('record-card');
  }
  if (selector === "[data-testid*='select-option']") {
    return String(node.getAttribute('data-testid') || '').includes('select-option');
  }
  if (selector === "[data-testid*='option']") {
    return String(node.getAttribute('data-testid') || '').includes('option');
  }
  if (selector === "[data-testid*='select']") {
    return String(node.getAttribute('data-testid') || '').includes('select');
  }
  if (selector === "[class*='RecordBoardCard']") return String(node.className || '').includes('RecordBoardCard');
  if (selector === "[class*='BoardCard']") return String(node.className || '').includes('BoardCard');
  if (selector === "[class*='Chip']") return String(node.className || '').includes('Chip');
  if (selector === "[class*='chip']") return String(node.className || '').includes('chip');
  if (selector === "[data-spv-mobile-card='true']") return node.getAttribute('data-spv-mobile-card') === 'true';
  if (selector === "[data-spv-mobile-card]") return node.getAttribute('data-spv-mobile-card') != null;
  if (selector === "[data-spv-stage-chip]") return node.getAttribute('data-spv-stage-chip') != null;
  if (selector === "[data-spv-stage-option]") return node.getAttribute('data-spv-stage-option') != null;
  if (selector === "[data-spv-search]") return node.getAttribute('data-spv-search') != null;
  if (selector === "[data-spv-mobile-list='true']") return node.getAttribute('data-spv-mobile-list') === 'true';
  if (selector === '#spv-native-mobile-cards [data-spv-mobile-card=\'true\']') {
    return node.getAttribute('data-spv-mobile-card') === 'true';
  }
  if (selector === '#spv-native-mobile-cards .spv-mobile-card') {
    return String(node.className || '').split(/\s+/).includes('spv-mobile-card');
  }
  if (selector === "a[href*='/object/opportunity/']") {
    return node.tagName === 'A' && String(node.href || node.getAttribute('href') || '').includes('/object/opportunity/');
  }
  if (selector === "a[href*='/object/person/']") {
    return node.tagName === 'A' && String(node.href || node.getAttribute('href') || '').includes('/object/person/');
  }
  if (selector === "a[href*='/object/task/']") {
    return node.tagName === 'A' && String(node.href || node.getAttribute('href') || '').includes('/object/task/');
  }
  if (selector === 'a[href]') return node.tagName === 'A' && Boolean(node.href || node.getAttribute('href'));
  if (selector === "a[href^='tel:']") return String(node.href || '').startsWith('tel:');
  if (selector === "a[href^='mailto:']") return String(node.href || '').startsWith('mailto:');
  if (selector === "input[type='search']") {
    return node.tagName === 'INPUT' && String(node.getAttribute('type') || node.type || '') === 'search';
  }
  if (selector === 'a') return node.tagName === 'A';
  if (selector === 'button') return node.tagName === 'BUTTON';
  if (selector === 'div') return node.tagName === 'DIV';
  if (selector === 'span') return node.tagName === 'SPAN';
  if (selector === 'li') return node.tagName === 'LI';
  if (selector === 'input') return node.tagName === 'INPUT';
  return false;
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
      type: '',
      value: '',
      children: [],
      childNodes: [],
      attrs: {},
      parentElement: null,
      style: {
        display: '',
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
        if (name === 'class') this.className = String(value);
        if (name === 'type') this.type = String(value);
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
        node.textContent = [node.textContent, child.textContent].filter(Boolean).join(' ').trim();
        node.innerText = node.textContent;
        return child;
      },
      addEventListener(type, handler) {
        node._listeners = node._listeners || {};
        node._listeners[type] = node._listeners[type] || [];
        node._listeners[type].push(handler);
      },
      click() {
        const event = {
          preventDefault() {},
          stopPropagation() {},
          target: node,
        };
        for (const handler of node._listeners?.click || []) handler(event);
      },
      closest(selector) {
        let current = node;
        while (current) {
          if (matchesSelector(current, selector) || (selector.startsWith('#') && current.id === selector.slice(1))) {
            return current;
          }
          if (selector.includes(',')) {
            const parts = selector.split(',').map((part) => part.trim());
            if (parts.some((part) => matchesSelector(current, part) || (part.startsWith('#') && current.id === part.slice(1)))) {
              return current;
            }
          }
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
        return all.filter((item) => matchesSelector(item, selector));
      },
      focus() {
        node._focused = true;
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
        const htmlValue = String(value);
        const text = htmlValue.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        node.textContent = text;
        node.innerText = text;
        const tagRe = /<([a-z0-9]+)([^>]*)>([\s\S]*?)<\/\1>|<([a-z0-9]+)([^>]*)\/>/gi;
        let match;
        const source = htmlValue;
        while ((match = tagRe.exec(source))) {
          const tagName = match[1] || match[4];
          const attrs = match[2] || match[5] || '';
          const inner = match[3] || '';
          const child = createNode(tagName);
          const attrRe = /([:@a-zA-Z0-9_-]+)(?:=(?:'([^']*)'|"([^"]*)"))?/g;
          let attrMatch;
          while ((attrMatch = attrRe.exec(attrs))) {
            child.setAttribute(attrMatch[1], attrMatch[2] ?? attrMatch[3] ?? '');
          }
          if (child.getAttribute('class')) child.className = child.getAttribute('class');
          child.innerHTML = inner;
          node.appendChild(child);
        }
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
      const combined = [...fromHtml, ...fromBody];
      if (selector.startsWith('#') && selector.includes(' ')) {
        const [hostSel, rest] = selector.split(/\s+(.+)/);
        const host = document.getElementById(hostSel.slice(1));
        return host ? host.querySelectorAll(rest) : [];
      }
      return combined;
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
  const purchases = extras.purchases || {
    configure: async () => {},
    getOfferings: async () => extras.offerings || { current: null, all: {} },
    getCustomerInfo: async () => ({ customerInfo: { entitlements: { active: {} } } }),
    restorePurchases: async () => ({ ok: true }),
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
    location: Object.assign(dom.location, {
      reload() {
        this.reloaded = true;
      },
    }),
    fetch: extras.fetch,
    document: dom.document,
    localStorage: extras.localStorage || createStorage(extras.storage || {}),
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
      getPlatform: () => 'android',
      Plugins: {
        Preferences,
        Purchases: purchases,
      },
    },
    SPV_REVENUECAT_ANDROID_KEY: extras.revenueCatKey || '',
    __SPV_PREFS_ALLOW_NON_NATIVE: true,
    __SPV_WORKSPACE_ALLOW_NON_NATIVE: true,
    __SPV_BILLING_ALLOW_NON_NATIVE: true,
  };
  if (Object.prototype.hasOwnProperty.call(extras, 'accountKind')) {
    sandbox.__SPV_ACCOUNT_KIND = extras.accountKind;
  }
  if (extras.accountTier) sandbox.SPV_ACCOUNT_TIER = extras.accountTier;
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.runInNewContext(billingSource, sandbox, { filename: 'billing-bridge.js' });
  vm.runInNewContext(prefsSource, sandbox, { filename: 'app-preferences.js' });
  vm.runInNewContext(workspaceSource, sandbox, { filename: 'native-workspace.js' });
  return { sandbox, document: dom.document, createNode: dom.createNode };
}

function addDealRow(ctx, { title, company, amount, stage, href }) {
  const row = ctx.createNode('div');
  row.className = 'table-row';
  row.setAttribute('class', 'table-row');
  row.setAttribute('data-testid', 'row-id-' + title);
  for (const value of [title, company, amount, stage]) {
    const cell = ctx.createNode('div');
    cell.className = 'table-cell';
    cell.setAttribute('class', 'table-cell');
    cell.textContent = value;
    cell.innerText = value;
    row.appendChild(cell);
  }
  const link = ctx.createNode('a');
  link.href = href;
  link.setAttribute('href', href);
  link.textContent = title;
  row.appendChild(link);
  ctx.document.body.appendChild(row);
  return row;
}

test('Solo card shows each price once and prefers live RevenueCat prices', async () => {
  assert.equal(workspaceSource.includes("spv-solo-prices"), true);
  assert.match(workspaceSource, /data-spv-price=/);
  const ctx = loadStack('https://acme.crm.scalepoint-ventures.com/settings/profile', 'de', {
    revenueCatKey: 'rc_public_android_test',
    accountKind: 'solo',
    offerings: {
      all: {
        default: {
          identifier: 'default',
          availablePackages: [
            { identifier: '$rc_monthly', product: { priceString: '14,99 €' } },
            { identifier: '$rc_annual', product: { priceString: '149,99 €' } },
          ],
        },
      },
    },
  });
  await ctx.sandbox.SPVBillingBridge.start();
  ctx.sandbox.SPVNativeWorkspace.renderAccountPanel();
  const markup = ctx.document.getElementById('spv-native-account-panel').getAttribute('data-spv-account-markup');
  const visible = markup.replace(/data-spv-price='[^']*'/g, '');
  assert.equal((visible.match(/14,99 €/g) || []).length, 1);
  assert.equal((visible.match(/149,99 €/g) || []).length, 1);
  assert.equal(markup.includes('spv-solo-prices'), false);
  assert.match(markup, /Monatlich/);
  assert.match(markup, /Jährlich/);
  assert.match(markup, /Käufe wiederherstellen/);

  const fallback = loadStack('https://acme.crm.scalepoint-ventures.com/settings/profile', 'en', {
    revenueCatKey: 'rc_public_android_test',
    accountKind: 'solo',
  });
  await fallback.sandbox.SPVBillingBridge.start();
  fallback.sandbox.SPVNativeWorkspace.renderAccountPanel();
  const fallbackMarkup = fallback.document.getElementById('spv-native-account-panel').getAttribute('data-spv-account-markup');
  const fallbackVisible = fallbackMarkup.replace(/data-spv-price='[^']*'/g, '');
  assert.equal((fallbackVisible.match(/€14\.99\/month/g) || []).length, 1);
  assert.equal((fallbackVisible.match(/€149\.99\/year/g) || []).length, 1);
  assert.match(fallbackMarkup, /Restore Purchases/);
  assert.equal(/restore purchases|käufe wiederherstellen/i.test(html), false);
});

test('Team vs Solo detection uses explicit flags and workspace state, defaulting to Solo', () => {
  assert.equal(workspaceSource.includes('document.body.innerText'), false);
  const flagged = loadStack('https://acme.crm.scalepoint-ventures.com/settings/profile', 'en', {
    accountTier: 'team',
  });
  assert.equal(flagged.sandbox.SPVNativeWorkspace.detectAccountKind(), 'team');

  const members = loadStack('https://acme.crm.scalepoint-ventures.com/settings/profile', 'en', {
    storage: {
      currentWorkspaceState: JSON.stringify({
        workspaceMembers: [{ id: 'a' }, { id: 'b' }],
      }),
    },
  });
  assert.equal(members.sandbox.SPVNativeWorkspace.detectAccountKind(), 'team');

  const noisy = loadStack('https://acme.crm.scalepoint-ventures.com/settings/profile', 'en');
  const teamWord = noisy.createNode('div');
  teamWord.textContent = 'Team Growth Scale seats Mitglieder workspace members';
  teamWord.innerText = teamWord.textContent;
  noisy.document.body.appendChild(teamWord);
  assert.equal(noisy.sandbox.SPVNativeWorkspace.detectAccountKind(), 'solo');

  const solo = loadStack('https://acme.crm.scalepoint-ventures.com/settings/profile', 'de', {
    revenueCatKey: 'rc_public_android_test',
  });
  solo.sandbox.SPVNativeWorkspace.renderAccountPanel();
});

test('Team workspaces see the managed note without checkout links', async () => {
  const ctx = loadStack('https://acme.crm.scalepoint-ventures.com/settings/profile', 'en', {
    revenueCatKey: 'rc_public_android_test',
    accountTier: 'team',
  });
  await ctx.sandbox.SPVBillingBridge.start();
  ctx.sandbox.SPVNativeWorkspace.renderAccountPanel();
  const markup = ctx.document.getElementById('spv-native-account-panel').getAttribute('data-spv-account-markup');
  assert.match(markup, /Managed on web by company admin/);
  assert.equal(markup.includes('solo-monthly'), false);
  assert.equal(markup.includes('stripe'), false);
  assert.equal(markup.includes('Restore Purchases'), false);
});

test('mobile cards, live search filter, and bottom-sheet stage picker use Twenty table-row DOM', () => {
  assert.match(css, /input\[type="search"\]/);
  assert.match(css, /min-height:\s*44px/);
  assert.match(css, /#spv-native-stage-sheet button/);
  assert.match(workspaceSource, /div\.table-row/);
  assert.match(workspaceSource, /data-table-row/);
  assert.match(workspaceSource, /row-id-/);
  assert.match(workspaceSource, /openStagePicker/);

  const ctx = loadStack('https://acme.crm.scalepoint-ventures.com/objects/opportunities', 'en');
  addDealRow(ctx, {
    title: 'Acme renewal',
    company: 'Acme GmbH',
    amount: '12.000 €',
    stage: 'Meeting',
    href: '/object/opportunity/deal-1',
  });
  addDealRow(ctx, {
    title: 'Globex expansion',
    company: 'Globex',
    amount: '4.500 €',
    stage: 'Proposal',
    href: '/object/opportunity/deal-2',
  });
  const chrome = ctx.sandbox.SPVNativeWorkspace.applyMobileWorkspaceChrome();
  assert.equal(chrome.applied, true);
  const records = ctx.sandbox.SPVNativeWorkspace.collectMobileRecords();
  assert.equal(records.length >= 2, true);
  assert.equal(records[0].title, 'Acme renewal');
  assert.equal(records[0].subtitle, 'Acme GmbH');
  assert.equal(records[0].amount, '12.000 €');
  assert.equal(records[0].stage, 'Meeting');

  const cards = ctx.document.getElementById('spv-native-mobile-cards');
  assert.equal(cards.hidden, false);
  assert.match(cards.innerHTML, /Acme renewal/);
  assert.match(cards.innerHTML, /spv-mobile-stage-chip/);

  const opened = ctx.sandbox.SPVNativeWorkspace.openMobileSearch();
  assert.equal(opened.method, 'mobile-search');
  const bar = ctx.document.getElementById('spv-native-mobile-search-bar');
  assert.equal(bar.hidden, false);
  assert.match(bar.innerHTML, /type='search'/);
  const filtered = ctx.sandbox.SPVNativeWorkspace.filterMobileCards('globex');
  assert.equal(filtered.visible, 1);

  const picker = ctx.sandbox.SPVNativeWorkspace.openStagePicker({
    href: '/object/opportunity/deal-1',
    stage: 'Meeting',
    sourceIndex: 0,
  });
  assert.equal(picker.opened, true);
  const sheet = ctx.document.getElementById('spv-native-stage-sheet');
  assert.equal(sheet.hidden, false);
  assert.match(sheet.innerHTML, /Change stage/);
  assert.match(sheet.innerHTML, /Meeting/);
  const applied = ctx.sandbox.SPVNativeWorkspace.applyDealStage('Proposal');
  assert.equal(applied.stage, 'Proposal');
  assert.equal(sheet.hidden, true);
});

test('live Twenty row-id and board-card DOM still become tappable mobile cards', () => {
  const deals = loadStack('https://acme.crm.scalepoint-ventures.com/objects/opportunities', 'en');
  const row = deals.createNode('div');
  row.setAttribute('data-testid', 'row-id-deal-live');
  row.setAttribute('data-selectable-id', 'deal-live');
  row.setAttribute('data-table-row', 'true');
  for (const [index, value] of ['Live ACME', 'ScalePoint', '9.900 €', 'Proposal'].entries()) {
    const cell = deals.createNode('div');
    cell.setAttribute('data-record-table-col', String(index));
    cell.className = 'record-table-cell-display';
    cell.setAttribute('class', 'record-table-cell-display');
    cell.textContent = value;
    cell.innerText = value;
    row.appendChild(cell);
  }
  deals.document.body.appendChild(row);
  deals.sandbox.SPVNativeWorkspace.applyMobileWorkspaceChrome();
  const records = deals.sandbox.SPVNativeWorkspace.collectMobileRecords();
  assert.equal(records.length >= 1, true);
  assert.equal(records[0].title, 'Live ACME');
  assert.equal(records[0].href, '/object/opportunity/deal-live');
  assert.match(deals.document.getElementById('spv-native-mobile-cards').innerHTML, /Live ACME/);

  const board = loadStack('https://acme.crm.scalepoint-ventures.com/objects/opportunities', 'de');
  const card = board.createNode('div');
  card.id = 'record-board-card-0-0';
  card.setAttribute('id', 'record-board-card-0-0');
  card.setAttribute('data-selectable-id', 'deal-board');
  card.className = 'record-board-card';
  card.setAttribute('class', 'record-board-card');
  card.textContent = 'Board Deal';
  card.innerText = 'Board Deal';
  board.document.body.appendChild(card);
  board.sandbox.SPVNativeWorkspace.applyMobileWorkspaceChrome();
  const boardRecords = board.sandbox.SPVNativeWorkspace.collectMobileRecords();
  assert.equal(boardRecords.length >= 1, true);
  assert.equal(boardRecords[0].href, '/object/opportunity/deal-board');
  assert.match(board.document.getElementById('spv-native-mobile-cards').innerHTML, /Board Deal/);
});

test('contact and task lists also render mobile cards and keep quick actions', () => {
  const contacts = loadStack('https://acme.crm.scalepoint-ventures.com/objects/people', 'de');
  const row = contacts.createNode('div');
  row.className = 'table-row';
  row.setAttribute('class', 'table-row');
  const name = contacts.createNode('div');
  name.className = 'table-cell';
  name.setAttribute('class', 'table-cell');
  name.textContent = 'Ada Lovelace';
  name.innerText = 'Ada Lovelace';
  const company = contacts.createNode('div');
  company.className = 'table-cell';
  company.setAttribute('class', 'table-cell');
  company.textContent = 'Analytical Engines';
  company.innerText = 'Analytical Engines';
  const link = contacts.createNode('a');
  link.href = '/object/person/ada';
  link.setAttribute('href', link.href);
  row.appendChild(name);
  row.appendChild(company);
  row.appendChild(link);
  contacts.document.body.appendChild(row);
  contacts.sandbox.SPVNativeWorkspace.applyMobileWorkspaceChrome();
  assert.match(contacts.document.getElementById('spv-native-mobile-cards').innerHTML, /Ada Lovelace/);

  const detail = loadStack('https://acme.crm.scalepoint-ventures.com/object/person/ada', 'en');
  const phone = detail.createNode('a');
  phone.href = 'tel:+491701234567';
  phone.setAttribute('href', phone.href);
  const mail = detail.createNode('a');
  mail.href = 'mailto:ada@example.com';
  mail.setAttribute('href', mail.href);
  detail.document.body.appendChild(phone);
  detail.document.body.appendChild(mail);
  const actions = detail.sandbox.SPVNativeWorkspace.ensureQuickActions();
  assert.equal(actions.visible, true);
  assert.match(detail.document.getElementById('spv-native-quick-actions').innerHTML, /Call/);
  assert.match(detail.document.getElementById('spv-native-quick-actions').innerHTML, /Email/);
  assert.match(detail.document.getElementById('spv-native-quick-actions').innerHTML, /Note/);
});

test('Android App Links auto-verify apex and wildcard workspace hosts for verify and Google redirect', async () => {
  runApplyNative();
  const manifest = readFileSync(join(root, 'android/app/src/main/AndroidManifest.xml'), 'utf8');
  assert.match(manifest, /android:autoVerify="true"/);
  assert.match(manifest, /android:host="crm.scalepoint-ventures.com" android:pathPrefix="\/verify"/);
  assert.match(manifest, /android:host="\*\.crm\.scalepoint-ventures\.com" android:pathPrefix="\/verify"/);
  assert.match(manifest, /android:host="crm.scalepoint-ventures.com" android:pathPrefix="\/auth\/google\/redirect"/);
  assert.match(manifest, /android:host="\*\.crm\.scalepoint-ventures\.com" android:pathPrefix="\/auth\/google\/redirect"/);
  assert.match(manifest, /<queries>/);
  assert.match(readFileSync(applyNative, 'utf8'), /\*\.crm\.scalepoint-ventures\.com/);

  const browserCalls = [];
  const sandbox = {
    console,
    URL,
    URLSearchParams,
    Promise,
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
    localStorage: createStorage(),
    sessionStorage: createStorage(),
    document: undefined,
    Capacitor: {
      isNativePlatform: () => true,
      Plugins: {
        Browser: {
          open: async () => {
            browserCalls.push('open');
          },
          close: async () => {
            browserCalls.push('close');
          },
        },
        App: { addListener() {} },
      },
    },
    crypto: webcrypto,
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.runInNewContext(ssoSource, sandbox, { filename: 'mobile-sso.js' });
  const redirect = 'https://crm.scalepoint-ventures.com/auth/google/redirect?code=abc';
  assert.equal(sandbox.SPVMobileSso.isAuthReturnUrl(redirect), true);
  const result = await sandbox.SPVMobileSso.handleAuthReturn(redirect);
  assert.equal(result.ok, true);
  assert.equal(browserCalls.includes('close'), true);
  assert.equal(sandbox.location.href, redirect);
});

test('signed-in globe locale switch persists workspace member locale then reloads', async () => {
  const calls = [];
  const ctx = loadStack('https://acme.crm.scalepoint-ventures.com/objects/opportunities', 'en', {
    storage: {
      currentWorkspaceMemberState: JSON.stringify({ id: 'member-42', locale: 'en' }),
      tokenPair: JSON.stringify({ accessToken: { token: 'access-token-1' } }),
    },
    fetch: async (url, init) => {
      calls.push({ url, init });
      return { ok: true, json: async () => ({ data: { updateWorkspaceMemberSettings: true } }) };
    },
  });
  const result = await ctx.sandbox.SPVNativeWorkspace.setLocale('de');
  if (ctx.sandbox.SPVAppPreferences && ctx.sandbox.SPVAppPreferences.start) {
    await ctx.sandbox.SPVAppPreferences.start();
  }
  assert.equal(result, 'de');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://acme.crm.scalepoint-ventures.com/metadata');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.credentials, 'include');
  assert.equal(calls[0].init.headers['Content-Type'], 'application/json');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer access-token-1');
  const body = JSON.parse(calls[0].init.body);
  assert.equal(
    body.query,
    'mutation UpdateWorkspaceMemberSettings($input: UpdateWorkspaceMemberSettingsInput!) { updateWorkspaceMemberSettings(input: $input) }',
  );
  assert.deepEqual(body.variables, {
    input: { workspaceMemberId: 'member-42', update: { locale: 'de-DE' } },
  });
  assert.equal(ctx.sandbox.localStorage.getItem('locale'), 'de-DE');
  assert.equal(ctx.sandbox.location.reloaded, true);

  const skipped = loadStack('https://acme.crm.scalepoint-ventures.com/objects/opportunities', 'en', {
    fetch: async () => {
      throw new Error('should not fetch');
    },
  });
  const skippedResult = await skipped.sandbox.SPVNativeWorkspace.syncSignedInWorkspaceLocale('de');
  assert.equal(skippedResult.skipped, true);
  assert.equal(skipped.sandbox.location.reloaded, undefined);

  const login = loadStack('https://crm.scalepoint-ventures.com/welcome', 'en', {
    storage: {
      currentWorkspaceMemberState: JSON.stringify({ id: 'member-42' }),
      tokenPair: JSON.stringify({ accessToken: { token: 'access-token-1' } }),
    },
    fetch: async () => {
      throw new Error('login should not sync member locale');
    },
  });
  await login.sandbox.SPVNativeWorkspace.setLocale('de');
  assert.equal(login.sandbox.localStorage.getItem('locale'), 'de');
  assert.equal(login.sandbox.location.reloaded, undefined);
});

test('v1.5.0 keeps P0 markers and bumps Android, iOS, and package versions', () => {
  runApplyNative();
  assert.equal(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version, '1.5.0');
  assert.match(readFileSync(join(root, 'android/app/build.gradle'), 'utf8'), /versionName "1\.5\.0"/);
  assert.match(readFileSync(join(root, 'ios/App/App/Info.plist'), 'utf8'), /<string>1\.5\.0<\/string>/);
  assert.match(readFileSync(join(root, 'ios/App/App.xcodeproj/project.pbxproj'), 'utf8'), /MARKETING_VERSION = 1\.5\.0;/);
  assert.match(workspaceSource, /#spv-native-bottom-nav/);
  assert.match(workspaceSource, /GrowthOsSession/);
  assert.match(workspaceSource, /spv-native-sso-error|Käufe wiederherstellen/);
  assert.match(ssoSource, /spv-native-sso-error/);
  const mainActivity = readFileSync(
    join(root, 'android/app/src/main/java/com/scalepointventures/crm/MainActivity.java'),
    'utf8',
  );
  assert.match(mainActivity, /GrowthOsSession/);
  assert.match(mainActivity, /SPV_REVENUECAT_ANDROID_KEY=\\"\\"/);
  assert.equal(billingSource.includes('sk_'), false);
});
