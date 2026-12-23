import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const applyNative = join(root, 'scripts/apply-native-config.mjs');
const variablesPath = join(root, 'android/variables.gradle');
const appGradlePath = join(root, 'android/app/build.gradle');
const rootGradlePath = join(root, 'android/build.gradle');

function runApplyNative(env = {}) {
  const result = spawnSync(process.execPath, [applyNative], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  return result;
}

test('apply-native enforces Android SDK 36 and minSdk 24', () => {
  const originalVariables = readFileSync(variablesPath, 'utf8');
  writeFileSync(
    variablesPath,
    originalVariables
      .replace(/minSdkVersion\s*=\s*\d+/, 'minSdkVersion = 23')
      .replace(/compileSdkVersion\s*=\s*\d+/, 'compileSdkVersion = 35')
      .replace(/targetSdkVersion\s*=\s*\d+/, 'targetSdkVersion = 35'),
  );

  try {
    runApplyNative();
    const variables = readFileSync(variablesPath, 'utf8');
    assert.match(variables, /minSdkVersion\s*=\s*24/);
    assert.match(variables, /compileSdkVersion\s*=\s*36/);
    assert.match(variables, /targetSdkVersion\s*=\s*36/);
    assert.match(readFileSync(rootGradlePath, 'utf8'), /com\.android\.tools\.build:gradle:8\.9\.1/);
    assert.match(
      readFileSync(appGradlePath, 'utf8'),
      /versionCode\(\(\(System\.getenv\("ANDROID_VERSION_CODE"\)/,
    );
  } finally {
    writeFileSync(variablesPath, originalVariables);
    runApplyNative();
  }
});

test('apply-native rejects a non-monotonic versionCode', () => {
  const result = spawnSync(process.execPath, [applyNative], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, ANDROID_VERSION_CODE: '0' },
  });
  assert.notEqual(result.status, 0);
  assert.match(`${result.stderr}${result.stdout}`, /positive integer/);
});

test('Play upload dry-run validates the AAB and default draft status', () => {
  const dir = mkdtempSync(join(tmpdir(), 'play-aab-'));
  const aabPath = join(dir, 'app-release.aab');
  writeFileSync(aabPath, 'fake-aab-bytes');

  const result = spawnSync(
    process.execPath,
    [join(root, 'scripts/upload-play-internal.mjs'), '--dry-run'],
    {
      cwd: root,
      encoding: 'utf8',
      env: {
        ...process.env,
        PLAY_AAB_PATH: aabPath,
        PLAY_PACKAGE_NAME: 'com.scalepointventures.crm',
        PLAY_RELEASE_STATUS: 'draft',
      },
    },
  );
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /Play package: com\.scalepointventures\.crm/);
  assert.match(result.stdout, /Play track: internal/);
  assert.match(result.stdout, /Release status: draft/);
  assert.match(result.stdout, /dry run: skipping Google Play upload/);
});
