import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const ssoSource = read('www/js/mobile-sso.js');

function load(native, enabled = true) {
  const calls = [];
  const location = {
    href: 'https://crm.scalepoint-ventures.com/welcome',
    pathname: '/welcome',
    hostname: 'crm.scalepoint-ventures.com',
    origin: 'https://crm.scalepoint-ventures.com',
  };
  const sandbox = {
    URL,
    URLSearchParams,
    setTimeout,
    clearTimeout,
    crypto: globalThis.crypto,
    TextEncoder,
    Uint8Array,
    btoa: (v) => Buffer.from(v, 'binary').toString('base64'),
    atob: (v) => Buffer.from(v, 'base64').toString('binary'),
    location,
    history: { replaceState() {} },
    navigator: { userAgent: native ? 'GrowthOSCRMNative/1.0' : 'Mozilla/5.0', language: 'en-US' },
    Capacitor: {
      isNativePlatform: () => native,
      Plugins: {
        Browser: {
          open: async (o) => { calls.push(['browser', o]); },
          close: async () => { calls.push(['close']); },
        },
      },
    },
    webkit: { messageHandlers: { spvAppleSignIn: { postMessage: (m) => calls.push(['apple', m]) } } },
    fetch: async (...args) => { calls.push(['fetch', ...args]); throw new Error('unexpected fetch'); },
    open() {},
    addEventListener() {},
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  const src = enabled ? ssoSource : ssoSource.replace('var SIWA_ENABLED = true;', 'var SIWA_ENABLED = false;');
  vm.runInNewContext(src, sandbox);
  return { sso: sandbox.SPVMobileSso, calls, location };
}

test('Sign in with Apple is enabled by default for v1.5.2 on native iOS and Android', async () => {
  assert.match(ssoSource, /var SIWA_ENABLED = true;/);
  const { sso, calls } = load(true, true);
  assert.equal(sso.SIWA_ENABLED, true);
  assert.equal(sso.hasNativeAppleSignIn(), true);
  sso.startMobileSso('apple').catch(() => {});
  assert.equal(calls.filter((c) => c[0] === 'apple').length, 1);

  const redirect = 'https://app.crm.scalepoint-ventures.com/auth/apple/redirect?code=abc';
  const parsed = sso.parseAppleRedirectReturnUrl(redirect);
  assert.equal(parsed?.kind, 'apple-redirect');
  const parsedViaReturn = sso.parseAuthReturnUrl(redirect);
  assert.equal(parsedViaReturn?.kind, 'apple-redirect');
});

test('Sign in with Apple can still be disabled via feature flag', async () => {
  for (const native of [true, false]) {
    const { sso, calls, location } = load(native, false);
    assert.equal(sso.SIWA_ENABLED, false);
    assert.equal(sso.hasNativeAppleSignIn(), false);
    await assert.rejects(sso.startMobileSso('apple', { allowNonNative: true }), /disabled/);
    assert.equal(sso.resolveAppleBrowserUrl('', '', ''), null);
    const redirect = 'https://app.crm.scalepoint-ventures.com/auth/apple/redirect?code=abc';
    assert.equal(sso.parseAppleRedirectReturnUrl(redirect), null);
    const result = await sso.handleAuthReturn(redirect);
    assert.equal(result.handled, false);
    assert.deepEqual(calls, []);
    assert.equal(location.href, 'https://crm.scalepoint-ventures.com/welcome');
  }
});

test('native builds register Apple sign-in handlers and Android App Links for /auth/apple/redirect', () => {
  const swift = read('ios/App/App/GrowthOsBridgeViewController.swift');
  const java = read('android/app/src/main/java/com/scalepointventures/crm/MainActivity.java');
  const manifest = read('android/app/src/main/AndroidManifest.xml');
  assert.match(swift, /private let signInWithAppleEnabled = true/);
  assert.match(swift, /if signInWithAppleEnabled \{\s*webView[.]configuration[.]userContentController[.]add\(self, name: "spvAppleSignIn"\)/);
  assert.match(java, /SIGN_IN_WITH_APPLE_ENABLED = true;/);
  assert.match(manifest, /android:host="crm\.scalepoint-ventures\.com" android:pathPrefix="\/auth\/apple\/redirect"/);
  assert.match(manifest, /android:host="app\.crm\.scalepoint-ventures\.com" android:pathPrefix="\/auth\/apple\/redirect"/);
  assert.match(manifest, /android:host="\*\.crm\.scalepoint-ventures\.com" android:pathPrefix="\/auth\/apple\/redirect"/);
});
