import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const applyNative = join(root, 'scripts/apply-native-config.mjs');
const podfilePath = join(root, 'ios/App/Podfile');
const pbxPath = join(root, 'ios/App/App.xcodeproj/project.pbxproj');
const infoPath = join(root, 'ios/App/App/Info.plist');
const stringsPath = join(root, 'android/app/src/main/res/values/strings.xml');
const mainActivityPath = join(
  root,
  'android/app/src/main/java/com/scalepointventures/crm/MainActivity.java',
);

function runApplyNative() {
  const result = spawnSync(process.execPath, [applyNative], {
    cwd: root,
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  return result;
}

test('apply-native enforces iOS 15.0, SPV CRM launcher labels, and ScalePoint CRM product name', () => {
  const originalPodfile = readFileSync(podfilePath, 'utf8');
  const originalPbx = readFileSync(pbxPath, 'utf8');
  const originalInfo = readFileSync(infoPath, 'utf8');
  const originalStrings = readFileSync(stringsPath, 'utf8');

  writeFileSync(podfilePath, originalPodfile.replace(/platform :ios, '[^']+'/, "platform :ios, '14.0'"));
  writeFileSync(pbxPath, originalPbx.replace(/IPHONEOS_DEPLOYMENT_TARGET = [^;]+;/g, 'IPHONEOS_DEPLOYMENT_TARGET = 14.0;'));
  writeFileSync(
    infoPath,
    originalInfo
      .replace(/<string>ScalePoint CRM<\/string>/g, '<string>Growth OS CRM</string>')
      .replace(/<string>SPV CRM<\/string>/g, '<string>Growth OS CRM</string>'),
  );
  writeFileSync(
    stringsPath,
    originalStrings
      .replace(/ScalePoint CRM/g, 'Growth OS CRM')
      .replace(/SPV CRM/g, 'Growth OS CRM'),
  );

  try {
    runApplyNative();
    assert.match(readFileSync(podfilePath, 'utf8'), /platform :ios, '15\.0'/);
    const pbx = readFileSync(pbxPath, 'utf8');
    assert.equal(pbx.includes('IPHONEOS_DEPLOYMENT_TARGET = 14.0;'), false);
    assert.match(pbx, /IPHONEOS_DEPLOYMENT_TARGET = 15\.0;/);
    assert.match(pbx, /MARKETING_VERSION = 1\.4\.1;/);
    const info = readFileSync(infoPath, 'utf8');
    assert.match(info, /<key>CFBundleShortVersionString<\/key>\s*<string>1\.4\.1<\/string>/);
    assert.match(info, /<key>CFBundleDisplayName<\/key>\s*<string>SPV CRM<\/string>/);
    assert.match(info, /<key>CFBundleName<\/key>\s*<string>ScalePoint CRM<\/string>/);
    assert.match(info, /<string>spvcrm<\/string>/);
    const strings = readFileSync(stringsPath, 'utf8');
    assert.match(strings, /<string name="app_name">SPV CRM<\/string>/);
    assert.match(strings, /<string name="title_activity_main">SPV CRM<\/string>/);
    assert.match(strings, /com\.scalepointventures\.crm/);
    const mainActivity = readFileSync(mainActivityPath, 'utf8');
    assert.match(mainActivity, /portal\.scalepoint-ventures\.com/);
    assert.match(mainActivity, /sign\.scalepoint-ventures\.com/);
    assert.match(mainActivity, /SPVInAppReview/);
    assert.match(mainActivity, /ScalePoint CRM/);
    const literals = [...mainActivity.matchAll(/"(?:\\.|[^"\\])*"/g)].map((match) => match[0]);
    assert.ok(literals.length > 1);
    for (const literal of literals) {
      const decoded = JSON.parse(literal);
      assert.ok(
        Buffer.byteLength(decoded, 'utf8') <= 65535,
        `Java string constant exceeds 65535 bytes: ${decoded.slice(0, 40)}`,
      );
    }
    assert.match(mainActivity, /builder\.append\("/);
    assert.match(mainActivity, /NATIVE_BRIDGE_JS = builder\.toString\(\)/);
    assert.equal(mainActivity.includes('NATIVE_BRIDGE_JS = "'), false);
  } finally {
    writeFileSync(podfilePath, originalPodfile);
    writeFileSync(pbxPath, originalPbx);
    writeFileSync(infoPath, originalInfo);
    writeFileSync(stringsPath, originalStrings);
    runApplyNative();
  }
});
