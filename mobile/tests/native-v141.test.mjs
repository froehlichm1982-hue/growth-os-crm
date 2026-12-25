import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = join(root, '..');
const applyNative = join(root, 'scripts/apply-native-config.mjs');
const billingSource = readFileSync(join(root, 'www/js/billing-bridge.js'), 'utf8');
const workspaceSource = readFileSync(join(root, 'www/js/native-workspace.js'), 'utf8');
const html = readFileSync(join(root, 'www/index.html'), 'utf8');
const capacitorConfig = readFileSync(join(root, 'capacitor.config.ts'), 'utf8');
const applySource = readFileSync(applyNative, 'utf8');
const androidWorkflow = readFileSync(join(repoRoot, '.github/workflows/mobile-android.yml'), 'utf8');
const iosWorkflow = readFileSync(join(repoRoot, '.github/workflows/mobile-ios.yml'), 'utf8');
const mainActivityPath = join(root, 'android/app/src/main/java/com/scalepointventures/crm/MainActivity.java');
const iosBridgePath = join(root, 'ios/App/App/GrowthOsBridgeViewController.swift');
const androidCapConfigPath = join(root, 'android/app/src/main/assets/capacitor.config.json');
const iosCapConfigPath = join(root, 'ios/App/App/capacitor.config.json');

function cleanEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  if (!Object.prototype.hasOwnProperty.call(extra, 'REVENUECAT_ANDROID_KEY')) {
    delete env.REVENUECAT_ANDROID_KEY;
  }
  if (!Object.prototype.hasOwnProperty.call(extra, 'REVENUECAT_IOS_KEY')) {
    delete env.REVENUECAT_IOS_KEY;
  }
  return env;
}

function runApplyNative(extraEnv = {}) {
  const result = spawnSync(process.execPath, [applyNative], {
    cwd: root,
    encoding: 'utf8',
    env: cleanEnv(extraEnv),
  });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  return result;
}

function loadBilling(overrides = {}) {
  const calls = {
    configure: [],
    offerings: 0,
    customerInfo: 0,
    packages: [],
    skus: [],
  };
  const sandbox = {
    console,
    Promise,
    navigator: { userAgent: 'GrowthOSCRMNative/1.0' },
    Capacitor: {
      isNativePlatform: () => true,
      getPlatform: () => overrides.platform || 'android',
      Plugins: {
        Purchases: {
          configure: async (opts) => {
            calls.configure.push(opts);
          },
          getOfferings: async () => {
            calls.offerings += 1;
            return overrides.offerings || { current: null, all: {} };
          },
          getCustomerInfo: async () => {
            calls.customerInfo += 1;
            return overrides.customerInfo || { customerInfo: { entitlements: { active: {} } } };
          },
          purchasePackage: async (opts) => {
            calls.packages.push(opts);
            return { customerInfo: overrides.customerInfo?.customerInfo || { entitlements: { active: { solo: { isActive: true } } } } };
          },
          getProducts: async ({ productIdentifiers }) => {
            calls.skus.push(productIdentifiers[0]);
            return { products: [{ identifier: productIdentifiers[0] }] };
          },
          purchaseStoreProduct: async ({ product }) => {
            calls.skus.push(product.identifier);
            return { productIdentifier: product.identifier };
          },
          restorePurchases: async () => ({ ok: true }),
        },
      },
      config: overrides.capacitorConfig,
    },
    __SPV_BILLING_ALLOW_NON_NATIVE: true,
    ...overrides.sandbox,
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.runInNewContext(billingSource, sandbox, { filename: 'billing-bridge.js' });
  return { api: sandbox.SPVBillingBridge, sandbox, calls };
}

test('CI workflows inject RevenueCat public SDK keys from secrets at sync and build time', () => {
  assert.match(androidWorkflow, /REVENUECAT_ANDROID_KEY:\s*\$\{\{\s*secrets\.REVENUECAT_ANDROID_KEY\s*\}\}/);
  assert.match(iosWorkflow, /REVENUECAT_IOS_KEY:\s*\$\{\{\s*secrets\.REVENUECAT_IOS_KEY\s*\}\}/);
  assert.match(androidWorkflow, /Sync Capacitor Android[\s\S]*REVENUECAT_ANDROID_KEY/);
  assert.match(iosWorkflow, /Sync Capacitor iOS[\s\S]*REVENUECAT_IOS_KEY/);
  assert.equal(androidWorkflow.includes('goog_'), false);
  assert.equal(iosWorkflow.includes('appl_'), false);
  assert.match(capacitorConfig, /REVENUECAT_ANDROID_KEY/);
  assert.match(capacitorConfig, /REVENUECAT_IOS_KEY/);
  assert.match(applySource, /REVENUECAT_ANDROID_KEY/);
  assert.match(applySource, /REVENUECAT_IOS_KEY/);
  assert.match(applySource, /plugins\.Purchases|plugins\.Purchases =/);
});

test('apply-native injects CI env keys and falls back to empty strings when unset', () => {
  const originalAndroidConfig = existsSync(androidCapConfigPath) ? readFileSync(androidCapConfigPath, 'utf8') : null;
  const originalIosConfig = existsSync(iosCapConfigPath) ? readFileSync(iosCapConfigPath, 'utf8') : null;
  mkdirSync(dirname(androidCapConfigPath), { recursive: true });
  mkdirSync(dirname(iosCapConfigPath), { recursive: true });
  writeFileSync(androidCapConfigPath, `${JSON.stringify({ appId: 'com.scalepointventures.crm', plugins: {} }, null, 2)}\n`);
  writeFileSync(iosCapConfigPath, `${JSON.stringify({ appId: 'com.scalepointventures.crm', plugins: {} }, null, 2)}\n`);

  try {
    runApplyNative({
      REVENUECAT_ANDROID_KEY: 'rc_android_ci_test_key',
      REVENUECAT_IOS_KEY: 'rc_ios_ci_test_key',
    });
    const injectedAndroid = readFileSync(mainActivityPath, 'utf8');
    const injectedIos = readFileSync(iosBridgePath, 'utf8');
    assert.match(injectedAndroid, /SPV_REVENUECAT_ANDROID_KEY=\\"rc_android_ci_test_key\\"/);
    assert.match(injectedAndroid, /SPV_REVENUECAT_IOS_KEY=\\"rc_ios_ci_test_key\\"/);
    assert.match(injectedIos, /SPV_REVENUECAT_ANDROID_KEY=\\"rc_android_ci_test_key\\"/);
    assert.match(injectedIos, /SPV_REVENUECAT_IOS_KEY=\\"rc_ios_ci_test_key\\"/);
    const androidCap = JSON.parse(readFileSync(androidCapConfigPath, 'utf8'));
    const iosCap = JSON.parse(readFileSync(iosCapConfigPath, 'utf8'));
    assert.equal(androidCap.plugins.Purchases.androidApiKey, 'rc_android_ci_test_key');
    assert.equal(androidCap.plugins.Purchases.iosApiKey, 'rc_ios_ci_test_key');
    assert.equal(iosCap.plugins.Purchases.androidApiKey, 'rc_android_ci_test_key');
    assert.equal(iosCap.plugins.Purchases.iosApiKey, 'rc_ios_ci_test_key');

    runApplyNative();
    const cleanAndroid = readFileSync(mainActivityPath, 'utf8');
    const cleanIos = readFileSync(iosBridgePath, 'utf8');
    assert.match(cleanAndroid, /SPV_REVENUECAT_ANDROID_KEY=\\"\\"/);
    assert.match(cleanAndroid, /SPV_REVENUECAT_IOS_KEY=\\"\\"/);
    assert.match(cleanIos, /SPV_REVENUECAT_ANDROID_KEY=\\"\\"/);
    assert.match(cleanIos, /SPV_REVENUECAT_IOS_KEY=\\"\\"/);
    assert.equal(cleanAndroid.includes('rc_android_ci_test_key'), false);
    assert.equal(cleanIos.includes('rc_ios_ci_test_key'), false);
    const cleanAndroidCap = JSON.parse(readFileSync(androidCapConfigPath, 'utf8'));
    const cleanIosCap = JSON.parse(readFileSync(iosCapConfigPath, 'utf8'));
    assert.equal(cleanAndroidCap.plugins.Purchases.androidApiKey, '');
    assert.equal(cleanIosCap.plugins.Purchases.iosApiKey, '');
  } finally {
    if (originalAndroidConfig == null) {
      if (existsSync(androidCapConfigPath)) unlinkSync(androidCapConfigPath);
    } else {
      writeFileSync(androidCapConfigPath, originalAndroidConfig);
    }
    if (originalIosConfig == null) {
      if (existsSync(iosCapConfigPath)) unlinkSync(iosCapConfigPath);
    } else {
      writeFileSync(iosCapConfigPath, originalIosConfig);
    }
    runApplyNative();
  }
});

test('checkEntitlement(solo) is a safe no-op without keys and reads entitlements.active.solo', async () => {
  const missing = loadBilling();
  const skipped = await missing.api.checkEntitlement('solo');
  assert.equal(skipped.ok, false);
  assert.equal(skipped.active, false);
  assert.equal(skipped.reason, 'missing-api-key');
  assert.equal(missing.calls.customerInfo, 0);

  const inactive = loadBilling({
    sandbox: { SPV_REVENUECAT_ANDROID_KEY: 'rc_public_android_test' },
    customerInfo: { customerInfo: { entitlements: { active: {} } } },
  });
  await inactive.api.start();
  const inactiveResult = await inactive.api.checkEntitlement('solo');
  assert.equal(inactiveResult.ok, true);
  assert.equal(inactiveResult.active, false);
  assert.equal(inactive.api.isEntitlementActive('solo'), false);

  const active = loadBilling({
    sandbox: { SPV_REVENUECAT_ANDROID_KEY: 'rc_public_android_test' },
    customerInfo: { customerInfo: { entitlements: { active: { solo: { identifier: 'solo', isActive: true } } } } },
  });
  await active.api.start();
  const activeResult = await active.api.checkEntitlement('solo');
  assert.equal(activeResult.ok, true);
  assert.equal(activeResult.active, true);
  assert.equal(activeResult.entitlement, 'solo');
  assert.equal(active.api.isEntitlementActive('solo'), true);
});

test('Offering default purchases $rc_monthly / $rc_annual and falls back to purchaseSku', async () => {
  const offerings = {
    current: { identifier: 'default' },
    all: {
      default: {
        identifier: 'default',
        availablePackages: [
          {
            identifier: '$rc_monthly',
            product: { identifier: 'spv_crm_solo_monthly', priceString: '€14.99' },
          },
          {
            identifier: '$rc_annual',
            product: { identifier: 'spv_crm_solo_yearly', priceString: '€149.99' },
          },
        ],
      },
    },
  };

  const monthly = loadBilling({
    sandbox: { SPV_REVENUECAT_ANDROID_KEY: 'rc_public_android_test' },
    offerings,
  });
  await monthly.api.start();
  assert.equal(monthly.api.packagePrices().monthly, '€14.99');
  assert.equal(monthly.api.packagePrices().yearly, '€149.99');
  const bought = await monthly.api.purchaseSoloPlan('monthly');
  assert.equal(bought.ok, true);
  assert.equal(bought.packageId, '$rc_monthly');
  assert.equal(bought.offeringId, 'default');
  assert.equal(monthly.calls.packages.length, 1);
  assert.equal(monthly.calls.packages[0].aPackage.identifier, '$rc_monthly');

  const yearly = loadBilling({
    sandbox: { SPV_REVENUECAT_ANDROID_KEY: 'rc_public_android_test' },
    offerings,
  });
  await yearly.api.start();
  const yearlyBought = await yearly.api.purchaseOfferingPackage('$rc_annual');
  assert.equal(yearlyBought.ok, true);
  assert.equal(yearly.calls.packages[0].aPackage.identifier, '$rc_annual');

  const fallback = loadBilling({
    sandbox: { SPV_REVENUECAT_ANDROID_KEY: 'rc_public_android_test' },
    offerings: { current: null, all: {} },
  });
  await fallback.api.start();
  const fallbackBought = await fallback.api.purchaseSoloPlan('yearly');
  assert.equal(fallbackBought.ok, true);
  assert.equal(fallbackBought.reason, 'purchased-sku-fallback');
  assert.equal(fallbackBought.sku, 'spv_crm_solo_yearly');
  assert.equal(fallback.calls.packages.length, 0);

  const missing = loadBilling();
  const blocked = await missing.api.purchaseSoloPlan('monthly');
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, 'missing-api-key');
});

test('Profile Solo card shows prices, restore target, and Solo active badge', async () => {
  assert.match(workspaceSource, /14,99 €\/Monat/);
  assert.match(workspaceSource, /149,99 €\/Jahr/);
  assert.match(workspaceSource, /€14\.99\/month/);
  assert.match(workspaceSource, /€149\.99\/year/);
  assert.match(workspaceSource, /Solo aktiv/);
  assert.match(workspaceSource, /Solo active/);
  assert.match(workspaceSource, /Käufe wiederherstellen/);
  assert.match(workspaceSource, /min-height:44px/);
  assert.equal(/restore purchases|käufe wiederherstellen/i.test(html), false);

  const sandbox = {
    console,
    URL,
    Promise,
    navigator: { userAgent: 'GrowthOSCRMNative/1.0', language: 'de-DE' },
    location: {
      href: 'https://acme.crm.scalepoint-ventures.com/settings/profile',
      origin: 'https://acme.crm.scalepoint-ventures.com',
      pathname: '/settings/profile',
      hostname: 'acme.crm.scalepoint-ventures.com',
      search: '',
    },
    document: null,
    localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    sessionStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    history: { length: 1, pushState() {}, replaceState() {} },
    innerWidth: 390,
    setTimeout,
    clearTimeout,
    addEventListener() {},
    MutationObserver: class { observe() {} },
    Capacitor: {
      isNativePlatform: () => true,
      getPlatform: () => 'android',
      Plugins: {
        Preferences: {
          get: async () => ({ value: null }),
          set: async () => {},
          remove: async () => {},
        },
        Purchases: {
          configure: async () => {},
          getOfferings: async () => ({
            all: {
              default: {
                identifier: 'default',
                availablePackages: [
                  { identifier: '$rc_monthly', product: { priceString: '14,99 €' } },
                  { identifier: '$rc_annual', product: { priceString: '149,99 €' } },
                ],
              },
            },
          }),
          getCustomerInfo: async () => ({
            customerInfo: { entitlements: { active: { solo: { identifier: 'solo', isActive: true } } } },
          }),
          restorePurchases: async () => ({ ok: true }),
        },
      },
    },
    SPV_REVENUECAT_ANDROID_KEY: 'rc_public_android_test',
    __SPV_PREFS_ALLOW_NON_NATIVE: true,
    __SPV_WORKSPACE_ALLOW_NON_NATIVE: true,
    __SPV_BILLING_ALLOW_NON_NATIVE: true,
    __SPV_ACCOUNT_KIND: 'solo',
  };

  const elements = new Map();
  function createNode(tag) {
    const node = {
      tagName: String(tag).toUpperCase(),
      id: '',
      hidden: false,
      children: [],
      attrs: {},
      style: { setProperty(name, value) { this[name] = value; } },
      setAttribute(name, value) {
        this.attrs[name] = String(value);
        if (name === 'id') {
          this.id = String(value);
          elements.set(this.id, this);
        }
      },
      getAttribute(name) {
        return Object.prototype.hasOwnProperty.call(this.attrs, name) ? this.attrs[name] : null;
      },
      appendChild(child) {
        child.parentElement = node;
        node.children.push(child);
        if (child.id) elements.set(child.id, child);
        return child;
      },
      addEventListener() {},
      querySelector() { return null; },
      querySelectorAll() { return []; },
    };
    Object.defineProperty(node, 'innerHTML', {
      get() { return node._html || ''; },
      set(value) { node._html = String(value); },
    });
    return node;
  }
  const documentElement = createNode('html');
  documentElement.lang = 'de';
  documentElement.classList = { add() {}, remove() {}, contains() { return false; } };
  const body = createNode('body');
  sandbox.document = {
    readyState: 'complete',
    documentElement,
    head: documentElement,
    body,
    cookie: '',
    getElementById(id) { return elements.get(id) || null; },
    createElement: createNode,
    querySelector() { return null; },
    querySelectorAll() { return []; },
    addEventListener() {},
  };
  documentElement.appendChild(body);
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.runInNewContext(billingSource, sandbox, { filename: 'billing-bridge.js' });
  vm.runInNewContext(workspaceSource, sandbox, { filename: 'native-workspace.js' });
  await sandbox.SPVBillingBridge.start();
  sandbox.SPVNativeWorkspace.renderAccountPanel();
  const markup = sandbox.document.getElementById('spv-native-account-panel').getAttribute('data-spv-account-markup');
  assert.match(markup, /Solo-Plan/);
  assert.match(markup, /Solo aktiv/);
  assert.match(markup, /14,99 €/);
  assert.match(markup, /149,99 €/);
  assert.match(markup, /Käufe wiederherstellen/);
  assert.match(markup, /data-package='\$rc_monthly'/);
  assert.match(markup, /data-package='\$rc_annual'/);
  assert.match(markup, /min-height:44px/);
  assert.equal(markup.includes('stripe'), false);
});

test('v1.4.1 version bump keeps P0 native markers intact', () => {
  runApplyNative();
  assert.equal(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version, '1.4.1');
  assert.match(readFileSync(join(root, 'android/app/build.gradle'), 'utf8'), /versionName "1\.4\.1"/);
  assert.match(readFileSync(join(root, 'ios/App/App/Info.plist'), 'utf8'), /<string>1\.4\.1<\/string>/);
  assert.match(readFileSync(join(root, 'ios/App/App.xcodeproj/project.pbxproj'), 'utf8'), /MARKETING_VERSION = 1\.4\.1;/);
  assert.match(workspaceSource, /#spv-native-bottom-nav/);
  assert.match(workspaceSource, /GrowthOsSession/);
  const manifest = readFileSync(join(root, 'android/app/src/main/AndroidManifest.xml'), 'utf8');
  assert.match(manifest, /<queries>/);
  const mainActivity = readFileSync(mainActivityPath, 'utf8');
  assert.match(mainActivity, /GrowthOsSession/);
  assert.match(mainActivity, /SPV_REVENUECAT_ANDROID_KEY=\\"\\"/);
});
