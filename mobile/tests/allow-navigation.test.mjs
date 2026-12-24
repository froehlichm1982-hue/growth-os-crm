import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const capacitorConfig = readFileSync(join(root, 'capacitor.config.ts'), 'utf8');
const bridgeSource = readFileSync(join(root, 'www/js/native-bridge.js'), 'utf8');

function loadBridge() {
  const sandbox = {
    console,
    URL,
    navigator: { userAgent: 'Mozilla/5.0' },
    location: { href: 'https://crm.scalepoint-ventures.com/' },
    document: undefined,
    Capacitor: {
      isNativePlatform: () => false,
      Plugins: {},
    },
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.runInNewContext(bridgeSource, sandbox, { filename: 'native-bridge.js' });
  return sandbox.SPVNative;
}

test('capacitor allowNavigation keeps CRM hosts and adds portal plus e-signature hosts', () => {
  for (const host of [
    'crm.scalepoint-ventures.com',
    '*.crm.scalepoint-ventures.com',
    'portal.scalepoint-ventures.com',
    '*.portal.scalepoint-ventures.com',
    'sign.scalepoint-ventures.com',
  ]) {
    assert.match(capacitorConfig, new RegExp(`['"]${host.replace(/\./g, '\\.')}['"]`));
  }
  assert.match(capacitorConfig, /appName:\s*'ScalePoint CRM'/);
  assert.match(capacitorConfig, /appId:\s*'com\.scalepointventures\.crm'/);
});

test('native bridge keeps portal and e-signature hosts inside the app', () => {
  const native = loadBridge();
  assert.equal(native.isAppHost('crm.scalepoint-ventures.com'), true);
  assert.equal(native.isAppHost('acme.crm.scalepoint-ventures.com'), true);
  assert.equal(native.isAppHost('portal.scalepoint-ventures.com'), true);
  assert.equal(native.isAppHost('acme.portal.scalepoint-ventures.com'), true);
  assert.equal(native.isAppHost('sign.scalepoint-ventures.com'), true);
  assert.equal(native.isAppHost('evil.example'), false);
  assert.equal(native.isAppHost('portal.scalepoint-ventures.com.evil.example'), false);
  assert.equal(native.isAppHost('sign.scalepoint-ventures.com.evil.example'), false);
});
