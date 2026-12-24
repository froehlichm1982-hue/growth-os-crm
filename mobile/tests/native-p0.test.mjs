import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const applyNative = join(root, 'scripts/apply-native-config.mjs');

function runApplyNative() {
  const result = spawnSync(process.execPath, [applyNative], {
    cwd: root,
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr || result.stdout);
}

test('native wrappers intercept Google OAuth and keep a readable Android status bar', () => {
  runApplyNative();

  const mainActivity = readFileSync(
    join(root, 'android/app/src/main/java/com/scalepointventures/crm/MainActivity.java'),
    'utf8',
  );
  assert.match(mainActivity, /shouldOverrideUrlLoading/);
  assert.match(mainActivity, /accounts\.google\.com/);
  assert.match(mainActivity, /\/auth\/google/);
  assert.match(mainActivity, /interceptSsoNavigation/);
  assert.match(mainActivity, /setAppearanceLightStatusBars\(true\)/);
  assert.match(mainActivity, /#F5F5F0/);

  const ios = readFileSync(join(root, 'ios/App/App/GrowthOsBridgeViewController.swift'), 'utf8');
  assert.match(ios, /decidePolicyFor/);
  assert.match(ios, /accounts\.google\.com/);
  assert.match(ios, /\/auth\/google/);
  assert.match(ios, /interceptSsoNavigation/);
  assert.match(ios, /atDocumentStart/);

  const styles = readFileSync(join(root, 'android/app/src/main/res/values/styles.xml'), 'utf8');
  assert.match(styles, /android:windowLightStatusBar">true/);
  assert.match(styles, /@color\/growth_os_status_bar/);

  const stylesV31 = readFileSync(
    join(root, 'android/app/src/main/res/values-v31/styles.xml'),
    'utf8',
  );
  assert.match(stylesV31, /windowSplashScreenAnimatedIcon">@drawable\/splash_icon/);
  assert.match(stylesV31, /windowSplashScreenBackground">@color\/growth_os_splash/);

  const launcherBg = readFileSync(
    join(root, 'android/app/src/main/res/values/ic_launcher_background.xml'),
    'utf8',
  );
  assert.match(launcherBg, /#0A1628/);
  assert.equal(launcherBg.includes('#FFFFFF'), false);
  assert.equal(launcherBg.includes('#111E32'), false);

  const capacitorConfig = readFileSync(join(root, 'capacitor.config.ts'), 'utf8');
  assert.match(capacitorConfig, /style:\s*'LIGHT'/);
  assert.match(capacitorConfig, /backgroundColor:\s*'#F5F5F0'/);
  assert.match(capacitorConfig, /overlaysWebView:\s*false/);
});

test('Android density splash assets are the ScalePoint splash, not the default white image', () => {
  runApplyNative();
  const branded = readFileSync(join(root, 'resources/splash.png'));
  const densities = [
    'drawable/splash.png',
    'drawable-port-hdpi/splash.png',
    'drawable-port-xxxhdpi/splash.png',
    'drawable-land-xxhdpi/splash.png',
  ];
  for (const rel of densities) {
    const actual = readFileSync(join(root, 'android/app/src/main/res', rel));
    assert.equal(actual.equals(branded), true, rel);
  }
  const splashIcon = readFileSync(join(root, 'android/app/src/main/res/drawable/splash_icon.png'));
  const mark = readFileSync(join(root, 'www/assets/mark.png'));
  assert.equal(splashIcon.equals(mark), true);
});
