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
  const verifyReturn = api.parseVerifyReturnUrl(
    'https://review.crm.scalepoint-ventures.com/verify?loginToken=test',
  );
  assert.equal(httpsReturn.source, 'universal-link');
  assert.equal(httpsReturn.code, VALID_CODE);
  assert.equal(customReturn.source, 'custom-scheme');
  assert.equal(customReturn.code, VALID_CODE);
  assert.equal(verifyReturn.source, 'universal-link');
  assert.equal(verifyReturn.url, 'https://review.crm.scalepoint-ventures.com/verify?loginToken=test');
  assert.equal(api.parseAuthReturnUrl('https://evil.example/mobile/auth-return?code=' + VALID_CODE), null);
  assert.equal(api.parseAuthReturnUrl('spvcrm://other?code=' + VALID_CODE), null);
  assert.equal(api.parseVerifyReturnUrl('https://evil.example/verify?loginToken=test'), null);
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

test('startMobileSso opens the live Google auth URL in the system browser', async () => {
  const ctx = loadSso();
  await ctx.native.startMobileSso('google', { tenant: 'acme' });
  assert.equal(ctx.browserCalls[0].type, 'open');
  const opened = new URL(ctx.browserCalls[0].opts.url);
  assert.equal(opened.origin, 'https://app.crm.scalepoint-ventures.com');
  assert.equal(opened.pathname, '/auth/google');
  assert.equal(opened.searchParams.get('tenant'), 'acme');
  assert.equal(ctx.browserCalls[0].opts.url.includes('/api/auth/start'), false);
  assert.equal(ctx.browserCalls[0].opts.url.includes('/api/sso/mobile-redeem'), false);
  assert.equal(ctx.localStorage.data.size, 0);
  assert.equal(ctx.sessionStorage.data.size, 0);
  assert.equal(ctx.preferenceWrites.length, 0);
});

test('verify App Link return closes the browser and navigates the WebView', async () => {
  const ctx = loadSso();
  await ctx.api.startMobileSso('google', { allowNonNative: true });
  const result = await ctx.api.handleAuthReturn(
    'https://review.crm.scalepoint-ventures.com/verify?loginToken=test',
  );
  assert.equal(result.ok, true);
  assert.equal(result.handled, true);
  assert.equal(ctx.browserCalls.some((call) => call.type === 'close'), true);
  assert.equal(ctx.fetchCalls.length, 0);
  assert.equal(ctx.sandbox.location.href, 'https://review.crm.scalepoint-ventures.com/verify?loginToken=test');
  assert.equal(ctx.localStorage.data.size, 0);
  assert.equal(ctx.sessionStorage.data.size, 0);
  assert.equal(ctx.preferenceWrites.length, 0);
});

test('blocked verify redirect does not navigate the WebView', async () => {
  const ctx = loadSso();
  await ctx.api.startMobileSso('google', { allowNonNative: true });
  const result = await ctx.api.handleAuthReturn('https://evil.example/verify?loginToken=test');
  assert.equal(result.handled, false);
  assert.equal(ctx.sandbox.location.href, 'https://crm.scalepoint-ventures.com/');
});

test('SSO sources do not persist tokens, codes, or nonces', () => {
  assert.equal(/localStorage|sessionStorage|Preferences/.test(ssoSource), false);
  assert.match(bridgeSource, /startMobileSso/);
  assert.match(bridgeSource, /\/auth\/google|interceptSsoNavigation/);
  assert.match(ssoSource, /https:\/\/app\.crm\.scalepoint-ventures\.com\/auth\/google/);
  assert.equal(ssoSource.includes('resolveGoogleBrowserUrl'), true);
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
  assert.equal(
    ctx.browserCalls[0].opts.url,
    'https://crm.scalepoint-ventures.com/auth/google?workspaceInviteHash=abc',
  );
  assert.equal(ctx.navigations.length, 0);
});

test('location.assign and accounts.google.com redirects start Google SSO', async () => {
  const ctx = loadSso();
  ctx.api.installNavigationHooks();
  ctx.sandbox.location.assign('https://crm.scalepoint-ventures.com/auth/google');
  await Promise.resolve();
  assert.equal(ctx.browserCalls.length, 1);
  assert.equal(ctx.browserCalls[0].opts.url, 'https://crm.scalepoint-ventures.com/auth/google');
  assert.equal(ctx.navigations.length, 0);

  ctx.api.resetForTests();
  ctx.browserCalls.length = 0;
  assert.equal(
    ctx.api.interceptSsoNavigation('https://accounts.google.com/o/oauth2/v2/auth?client_id=abc'),
    true,
  );
  await Promise.resolve();
  assert.equal(ctx.browserCalls.length, 1);
  assert.equal(
    ctx.browserCalls[0].opts.url,
    'https://accounts.google.com/o/oauth2/v2/auth?client_id=abc',
  );
});

test('deep-link return from Custom Tabs closes the browser and re-enters the app', async () => {
  const ctx = loadSso();
  ctx.api.installNavigationHooks();
  ctx.sandbox.open('/auth/google', '_self');
  await Promise.resolve();
  assert.equal(ctx.browserCalls[0].opts.url, 'https://app.crm.scalepoint-ventures.com/auth/google');

  const verify = await ctx.api.handleAuthReturn(
    'https://review.crm.scalepoint-ventures.com/verify?loginToken=test',
  );
  assert.equal(verify.ok, true);
  assert.equal(verify.handled, true);
  assert.equal(ctx.browserCalls.some((call) => call.type === 'close'), true);
  assert.equal(ctx.fetchCalls.length, 0);
  assert.equal(ctx.sandbox.location.href, 'https://review.crm.scalepoint-ventures.com/verify?loginToken=test');
});
