import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';
import assert from 'node:assert/strict';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ssoSource = readFileSync(join(root, 'www/js/mobile-sso.js'), 'utf8');
const bridgeSource = readFileSync(join(root, 'www/js/native-bridge.js'), 'utf8');
const VALID_CODE = 'abcdefghijklmnopqrstuvwxyz012345';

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
    clear() {
      data.clear();
    },
  };
}

function loadSso(overrides = {}) {
  const localStorage = createStorage();
  const sessionStorage = createStorage();
  const preferenceWrites = [];
  const browserCalls = [];
  const fetchCalls = [];
  const navigations = [];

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
      href: 'https://crm.scalepoint-ventures.com/',
      assign(url) {
        navigations.push(url);
        this.href = url;
      },
      replace(url) {
        navigations.push(url);
        this.href = url;
      },
    },
    open(url) {
      navigations.push(url);
      return { closed: false };
    },
    localStorage,
    sessionStorage,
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
        App: {
          addListener: () => {},
        },
        Preferences: {
          set: async (entry) => {
            preferenceWrites.push(entry);
          },
          get: async () => ({ value: null }),
        },
      },
    },
    fetch: async (url, init) => {
      fetchCalls.push({ url, init });
      return {
        ok: true,
        status: 200,
        json: async () => ({
          redirectUrl: 'https://acme.crm.scalepoint-ventures.com/objects/companies',
        }),
      };
    },
    ...overrides,
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.runInNewContext(ssoSource, sandbox, { filename: 'mobile-sso.js' });
  return {
    api: sandbox.SPVMobileSso,
    native: sandbox.SPVNative,
    sandbox,
    localStorage,
    sessionStorage,
    preferenceWrites,
    browserCalls,
    fetchCalls,
    navigations,
  };
}

test('nonce generation is 32-byte base64url and unique', () => {
  const { api } = loadSso();
  const first = api.generateNonce();
  const second = api.generateNonce();
  assert.match(first, /^[A-Za-z0-9_-]+$/);
  assert.equal(first.includes('='), false);
  assert.equal(Buffer.from(first, 'base64url').length, 32);
  assert.notEqual(first, second);
});

test('parses Universal Link and custom scheme auth-return URLs', () => {
  const { api } = loadSso();
  const httpsReturn = api.parseAuthReturnUrl(
    `https://crm.scalepoint-ventures.com/mobile/auth-return?code=${VALID_CODE}`,
  );
  const customReturn = api.parseAuthReturnUrl(`spvcrm://auth-return?code=${VALID_CODE}`);
  assert.equal(httpsReturn.source, 'universal-link');
  assert.equal(httpsReturn.code, VALID_CODE);
  assert.equal(customReturn.source, 'custom-scheme');
  assert.equal(customReturn.code, VALID_CODE);
  assert.equal(api.parseAuthReturnUrl('https://evil.example/mobile/auth-return?code=' + VALID_CODE), null);
  assert.equal(api.parseAuthReturnUrl('spvcrm://other?code=' + VALID_CODE), null);
});

test('strict redirect host validation blocks open redirects', () => {
  const { api } = loadSso();
  assert.equal(api.isSafeRedirectUrl('https://crm.scalepoint-ventures.com/welcome'), true);
  assert.equal(api.isSafeRedirectUrl('https://acme.crm.scalepoint-ventures.com/objects'), true);
  assert.equal(api.isSafeRedirectUrl('https://evil.example/phish'), false);
  assert.equal(api.isSafeRedirectUrl('https://crm.scalepoint-ventures.com.evil.example/'), false);
  assert.equal(api.isSafeRedirectUrl('http://crm.scalepoint-ventures.com/'), false);
  assert.equal(api.isSafeRedirectUrl('javascript:alert(1)'), false);
  assert.equal(api.resolveSafeRedirect({ redirectUrl: 'https://evil.example/' }), null);
  assert.equal(api.resolveSafeRedirect({ redirectPath: '//evil.example' }), null);
  assert.equal(
    api.resolveSafeRedirect({ redirectPath: '/objects/people' }),
    'https://crm.scalepoint-ventures.com/objects/people',
  );
});

test('startMobileSso keeps nonce in memory and opens the system browser', async () => {
  const ctx = loadSso();
  await ctx.native.startMobileSso('google', { tenant: 'acme' });
  const nonce = ctx.api.peekNonce();
  assert.ok(nonce);
  assert.equal(Buffer.from(nonce, 'base64url').length, 32);
  assert.equal(ctx.browserCalls[0].type, 'open');
  const opened = new URL(ctx.browserCalls[0].opts.url);
  assert.equal(opened.origin, 'https://crm.scalepoint-ventures.com');
  assert.equal(opened.pathname, '/api/auth/start');
  assert.equal(opened.searchParams.get('provider'), 'google');
  assert.equal(opened.searchParams.get('client'), 'mobile');
  assert.equal(opened.searchParams.get('nonce'), nonce);
  assert.equal(opened.searchParams.get('tenant'), 'acme');
  assert.equal(ctx.localStorage.data.size, 0);
  assert.equal(ctx.sessionStorage.data.size, 0);
  assert.equal(ctx.preferenceWrites.length, 0);
});

test('auth return consumes the in-memory nonce once and never persists secrets', async () => {
  const ctx = loadSso();
  await ctx.api.startMobileSso('apple', { allowNonNative: true });
  const nonce = ctx.api.peekNonce();
  const result = await ctx.api.handleAuthReturn(
    `https://crm.scalepoint-ventures.com/mobile/auth-return?code=${VALID_CODE}`,
  );
  assert.equal(result.ok, true);
  assert.equal(ctx.api.peekNonce(), null);
  assert.equal(ctx.browserCalls.some((call) => call.type === 'close'), true);
  assert.equal(ctx.fetchCalls.length, 1);
  assert.equal(ctx.fetchCalls[0].url, 'https://crm.scalepoint-ventures.com/api/sso/mobile-redeem');
  assert.equal(ctx.fetchCalls[0].init.credentials, 'include');
  assert.equal(ctx.fetchCalls[0].init.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(ctx.fetchCalls[0].init.body), { code: VALID_CODE, nonce });
  assert.equal(ctx.sandbox.location.href, 'https://acme.crm.scalepoint-ventures.com/objects/companies');

  const replay = await ctx.api.handleAuthReturn(`spvcrm://auth-return?code=${VALID_CODE}`);
  assert.equal(replay.ok, false);
  assert.equal(replay.reason, 'missing-nonce');
  assert.equal(ctx.fetchCalls.length, 1);
  assert.equal(ctx.localStorage.data.size, 0);
  assert.equal(ctx.sessionStorage.data.size, 0);
  assert.equal(ctx.preferenceWrites.length, 0);
});

test('blocked redeem redirect does not navigate the WebView', async () => {
  const ctx = loadSso({
    fetch: async () => ({
      ok: true,
      status: 200,
      json: async () => ({ redirectUrl: 'https://evil.example/steal' }),
    }),
  });
  await ctx.api.startMobileSso('google', { allowNonNative: true });
  const result = await ctx.api.handleAuthReturn(`spvcrm://auth-return?code=${VALID_CODE}`);
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'blocked-redirect');
  assert.equal(ctx.sandbox.location.href, 'https://crm.scalepoint-ventures.com/');
});

test('SSO sources do not persist tokens, codes, or nonces', () => {
  assert.equal(/localStorage|sessionStorage|Preferences/.test(ssoSource), false);
  assert.match(bridgeSource, /startMobileSso/);
  assert.match(bridgeSource, /\/auth\/google|interceptSsoNavigation/);
  assert.match(ssoSource, /credentials:\s*"include"/);
  assert.match(ssoSource, /window\.open|root\.open/);
  assert.match(ssoSource, /accounts\.google\.com/);
});

test('recognizes Google OAuth start URLs on CRM hosts and accounts.google.com', () => {
  const { api } = loadSso();
  assert.equal(api.ssoProviderFromUrl('/auth/google'), 'google');
  assert.equal(
    api.ssoProviderFromUrl('https://crm.scalepoint-ventures.com/auth/google?workspaceInviteHash=abc'),
    'google',
  );
  assert.equal(
    api.ssoProviderFromUrl('https://acme.crm.scalepoint-ventures.com/auth/google'),
    'google',
  );
  assert.equal(
    api.ssoProviderFromUrl('https://accounts.google.com/o/oauth2/v2/auth?client_id=abc'),
    'google',
  );
  assert.equal(api.isGoogleOauthUrl('https://accounts.google.com/o/oauth2/v2/auth'), true);
  assert.equal(api.ssoProviderFromUrl('https://crm.scalepoint-ventures.com/welcome'), null);
  assert.equal(api.ssoProviderFromUrl('https://evil.example/auth/google'), null);
});

test('window.open to /auth/google launches the system browser instead of the WebView', async () => {
  const ctx = loadSso();
  ctx.api.installNavigationHooks();
  const opened = ctx.sandbox.open(
    'https://crm.scalepoint-ventures.com/auth/google?workspaceInviteHash=abc',
    '_self',
  );
  assert.equal(opened, null);
  await Promise.resolve();
  assert.equal(ctx.browserCalls.length, 1);
  assert.equal(ctx.browserCalls[0].type, 'open');
  const startUrl = new URL(ctx.browserCalls[0].opts.url);
  assert.equal(startUrl.pathname, '/api/auth/start');
  assert.equal(startUrl.searchParams.get('provider'), 'google');
  assert.equal(startUrl.searchParams.get('client'), 'mobile');
  assert.equal(ctx.navigations.length, 0);
});

test('location.assign and accounts.google.com redirects start Google SSO', async () => {
  const ctx = loadSso();
  ctx.api.installNavigationHooks();
  ctx.sandbox.location.assign('https://crm.scalepoint-ventures.com/auth/google');
  await Promise.resolve();
  assert.equal(ctx.browserCalls.length, 1);
  assert.equal(ctx.navigations.length, 0);

  ctx.api.resetForTests();
  ctx.browserCalls.length = 0;
  assert.equal(
    ctx.api.interceptSsoNavigation('https://accounts.google.com/o/oauth2/v2/auth?client_id=abc'),
    true,
  );
  await Promise.resolve();
  assert.equal(ctx.browserCalls.length, 1);
  assert.equal(new URL(ctx.browserCalls[0].opts.url).searchParams.get('provider'), 'google');
});

test('deep-link return from Custom Tabs redeems the code and re-enters the app', async () => {
  const ctx = loadSso();
  ctx.api.installNavigationHooks();
  ctx.sandbox.open('/auth/google', '_self');
  await Promise.resolve();
  const nonce = ctx.api.peekNonce();
  assert.ok(nonce);

  const custom = await ctx.api.handleAuthReturn(`spvcrm://auth-return?code=${VALID_CODE}`);
  assert.equal(custom.ok, true);
  assert.equal(custom.handled, true);
  assert.equal(ctx.browserCalls.some((call) => call.type === 'close'), true);
  assert.equal(ctx.sandbox.location.href, 'https://acme.crm.scalepoint-ventures.com/objects/companies');

  const replay = await ctx.api.handleAuthReturn(
    `https://crm.scalepoint-ventures.com/mobile/auth-return?code=${VALID_CODE}`,
  );
  assert.equal(replay.ok, false);
  assert.equal(replay.reason, 'missing-nonce');
});
