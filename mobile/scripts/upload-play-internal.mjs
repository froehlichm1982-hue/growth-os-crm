import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const PACKAGE_NAME = process.env.PLAY_PACKAGE_NAME || 'com.scalepointventures.crm';
const TRACK = process.env.PLAY_TRACK || 'internal';
const AAB_PATH = resolve(
  process.env.PLAY_AAB_PATH ||
    'android/app/build/outputs/bundle/release/app-release.aab',
);
const MAPPING_PATH = resolve(
  process.env.PLAY_MAPPING_PATH ||
    'android/app/build/outputs/mapping/release/mapping.txt',
);
const ACCESS_TOKEN = process.env.PLAY_ACCESS_TOKEN || '';
const REQUESTED_STATUS = (process.env.PLAY_RELEASE_STATUS || 'draft').trim().toLowerCase();
const DRY_RUN = process.env.PLAY_DRY_RUN === '1' || process.argv.includes('--dry-run');

const API_ROOT = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE_NAME}`;
const UPLOAD_ROOT = `https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/${PACKAGE_NAME}`;

function fail(message) {
  console.error(message);
  process.exit(1);
}

function normalizeStatus(value) {
  if (value === 'draft' || value === 'completed') return value;
  fail(`PLAY_RELEASE_STATUS must be draft or completed, got ${value}`);
}

async function readError(response) {
  const text = await response.text();
  try {
    const json = JSON.parse(text);
    return json.error?.message || text;
  } catch {
    return text || `${response.status} ${response.statusText}`;
  }
}

async function playFetch(url, { method = 'GET', token, body, contentType } = {}) {
  const headers = { Authorization: `Bearer ${token}` };
  if (contentType) headers['Content-Type'] = contentType;
  const response = await fetch(url, {
    method,
    headers,
    body,
  });
  if (!response.ok) {
    const detail = await readError(response);
    const error = new Error(`${method} ${url.split('?')[0]} -> ${response.status}: ${detail}`);
    error.status = response.status;
    error.detail = detail;
    throw error;
  }
  if (response.status === 204) return {};
  const text = await response.text();
  return text ? JSON.parse(text) : {};
}

function isDraftOnlyAppError(error) {
  const detail = `${error.detail || ''} ${error.message || ''}`.toLowerCase();
  return (
    detail.includes('only releases with status draft') ||
    detail.includes('draft app') ||
    detail.includes('not yet published') ||
    (detail.includes('completed') && detail.includes('draft'))
  );
}

function needsChangesNotSentForReview(error) {
  const detail = `${error.detail || ''} ${error.message || ''}`.toLowerCase();
  return detail.includes('changesnotsentforreview') || detail.includes('changes not sent for review');
}

async function assignTrack(token, editId, versionCode, status) {
  return playFetch(`${API_ROOT}/edits/${editId}/tracks/${TRACK}`, {
    method: 'PUT',
    token,
    contentType: 'application/json',
    body: JSON.stringify({
      track: TRACK,
      releases: [
        {
          name: `${PACKAGE_NAME} (${versionCode})`,
          versionCodes: [String(versionCode)],
          status,
        },
      ],
    }),
  });
}

async function commitEdit(token, editId, changesNotSentForReview) {
  const query = changesNotSentForReview ? '?changesNotSentForReview=true' : '';
  return playFetch(`${API_ROOT}/edits/${editId}:commit${query}`, {
    method: 'POST',
    token,
  });
}

async function deleteEdit(token, editId) {
  try {
    await playFetch(`${API_ROOT}/edits/${editId}`, { method: 'DELETE', token });
  } catch (error) {
    console.error(`failed to delete Play edit ${editId}: ${error.message}`);
  }
}

async function uploadBundle(token, editId, aabBytes) {
  return playFetch(`${UPLOAD_ROOT}/edits/${editId}/bundles?uploadType=media`, {
    method: 'POST',
    token,
    contentType: 'application/octet-stream',
    body: aabBytes,
  });
}

async function uploadMapping(token, editId, versionCode) {
  if (!existsSync(MAPPING_PATH)) {
    console.warn(`mapping.txt not found at ${MAPPING_PATH}; skipping Play deobfuscation upload`);
    return;
  }
  const mappingBytes = readFileSync(MAPPING_PATH);
  if (mappingBytes.length === 0) {
    console.warn(`mapping.txt at ${MAPPING_PATH} is empty; skipping Play deobfuscation upload`);
    return;
  }
  try {
    await playFetch(
      `${UPLOAD_ROOT}/edits/${editId}/apks/${versionCode}/deobfuscationFiles/proguard?uploadType=media`,
      {
        method: 'POST',
        token,
        contentType: 'application/octet-stream',
        body: mappingBytes,
      },
    );
    console.log(`Uploaded mapping.txt for versionCode ${versionCode} (${mappingBytes.length} bytes)`);
  } catch (error) {
    console.warn(`mapping.txt upload failed (non-fatal): ${error.message}`);
  }
}

async function main() {
  const status = normalizeStatus(REQUESTED_STATUS);
  if (!existsSync(AAB_PATH)) {
    fail(`AAB not found at ${AAB_PATH}`);
  }
  const aabBytes = readFileSync(AAB_PATH);
  if (aabBytes.length < 4) {
    fail(`AAB at ${AAB_PATH} is empty`);
  }

  console.log(`Play package: ${PACKAGE_NAME}`);
  console.log(`Play track: ${TRACK}`);
  console.log(`Release status: ${status}`);
  console.log(`AAB: ${AAB_PATH} (${aabBytes.length} bytes)`);
  if (existsSync(MAPPING_PATH)) {
    console.log(`mapping.txt: ${MAPPING_PATH}`);
  } else {
    console.warn(`mapping.txt not found at ${MAPPING_PATH}; Play deobfuscation upload will be skipped`);
  }

  if (DRY_RUN) {
    console.log('dry run: skipping Google Play upload');
    return;
  }
  if (!ACCESS_TOKEN) {
    fail('PLAY_ACCESS_TOKEN is required');
  }

  const edit = await playFetch(`${API_ROOT}/edits`, {
    method: 'POST',
    token: ACCESS_TOKEN,
    contentType: 'application/json',
    body: JSON.stringify({}),
  });
  const editId = edit.id;
  if (!editId) {
    fail('Google Play did not return an edit id');
  }

  try {
    const uploaded = await uploadBundle(ACCESS_TOKEN, editId, aabBytes);
    const versionCode = uploaded.versionCode;
    if (!versionCode) {
      throw new Error('Google Play bundle upload did not return a versionCode');
    }
    console.log(`Uploaded bundle versionCode ${versionCode}`);
    await uploadMapping(ACCESS_TOKEN, editId, versionCode);

    let appliedStatus = status;
    try {
      await assignTrack(ACCESS_TOKEN, editId, versionCode, appliedStatus);
    } catch (error) {
      if (appliedStatus === 'completed' && isDraftOnlyAppError(error)) {
        console.log('Play rejected a completed release for this app; retrying as draft');
        appliedStatus = 'draft';
        await assignTrack(ACCESS_TOKEN, editId, versionCode, appliedStatus);
      } else {
        throw error;
      }
    }

    try {
      await commitEdit(ACCESS_TOKEN, editId, false);
    } catch (error) {
      if (needsChangesNotSentForReview(error)) {
        console.log('Retrying Play commit with changesNotSentForReview=true');
        await commitEdit(ACCESS_TOKEN, editId, true);
      } else if (appliedStatus === 'completed' && isDraftOnlyAppError(error)) {
        console.log('Play commit requires a draft release; retrying as draft');
        appliedStatus = 'draft';
        await assignTrack(ACCESS_TOKEN, editId, versionCode, appliedStatus);
        await commitEdit(ACCESS_TOKEN, editId, true);
      } else {
        throw error;
      }
    }

    console.log(
      `Committed ${PACKAGE_NAME} versionCode ${versionCode} to the ${TRACK} track as ${appliedStatus}`,
    );
  } catch (error) {
    await deleteEdit(ACCESS_TOKEN, editId);
    throw error;
  }
}

main().catch((error) => {
  fail(error.message || String(error));
});
