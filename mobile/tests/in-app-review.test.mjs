import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const reviewSource = readFileSync(join(root, 'www/js/in-app-review.js'), 'utf8');
const DAY_MS = 24 * 60 * 60 * 1000;

function loadReview(overrides = {}) {
  const preferenceStore = new Map();
  const reviewCalls = [];
  const listeners = new Map();

  const sandbox = {
    console,
    URL,
    Promise,
    Date,
    navigator: { userAgent: 'GrowthOSCRMNative/1.0' },
    document: undefined,
    Capacitor: {
      isNativePlatform: () => true,
      Plugins: {
        Preferences: {
          get: async ({ key }) => ({
            value: preferenceStore.has(key) ? preferenceStore.get(key) : null,
          }),
          set: async ({ key, value }) => {
            preferenceStore.set(key, String(value));
          },
        },
        InAppReview: {
          requestReview: async () => {
            reviewCalls.push({ at: Date.now() });
          },
        },
      },
    },
    addEventListener(type, handler) {
      const list = listeners.get(type) || [];
      list.push(handler);
      listeners.set(type, list);
    },
    ...overrides,
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.runInNewContext(reviewSource, sandbox, { filename: 'in-app-review.js' });
  return {
    api: sandbox.SPVInAppReview,
    native: sandbox.SPVNative,
    sandbox,
    preferenceStore,
    reviewCalls,
    listeners,
  };
}

test('review helper source never gates or incentivizes ratings', () => {
  assert.equal(/do you like|enjoying the app|rate us|leave a review|incentive/i.test(reviewSource), false);
  assert.match(reviewSource, /requestReview/);
  assert.equal(reviewSource.includes('90'), true);
});

test('canPrompt enforces launch, error, first-milestone, and 90-day throttle rules', () => {
  const { api } = loadReview();
  const now = Date.UTC(2026, 11, 24);

  const launch = api.canPrompt({
    milestone: 'deal-completed',
    now,
    lastPromptAt: 0,
    alreadySeen: false,
    fromLaunch: true,
  });
  assert.equal(launch.ok, false);
  assert.equal(launch.reason, 'launch');

  const error = api.canPrompt({
    milestone: 'deal-completed',
    now,
    lastPromptAt: 0,
    alreadySeen: false,
    hadError: true,
  });
  assert.equal(error.ok, false);
  assert.equal(error.reason, 'error');

  const seen = api.canPrompt({
    milestone: 'deal-completed',
    now,
    lastPromptAt: 0,
    alreadySeen: true,
  });
  assert.equal(seen.ok, false);
  assert.equal(seen.reason, 'not-first');

  const throttled = api.canPrompt({
    milestone: 'document-signed',
    now,
    lastPromptAt: now - 10 * DAY_MS,
    alreadySeen: false,
  });
  assert.equal(throttled.ok, false);
  assert.equal(throttled.reason, 'throttled');

  const eligible = api.canPrompt({
    milestone: 'document-signed',
    now,
    lastPromptAt: now - 90 * DAY_MS,
    alreadySeen: false,
  });
  assert.equal(eligible.ok, true);
  assert.equal(eligible.reason, 'eligible');
});

test('first completed deal requests the native review prompt once', async () => {
  const ctx = loadReview();
  const first = await ctx.native.onPositiveMilestone('deal-completed', { now: 1_000 });
  const second = await ctx.api.onPositiveMilestone('deal_completed', { now: 2_000 });
  const third = await ctx.api.onPositiveMilestone('deal-completed', {
    now: 1_000 + 90 * DAY_MS,
  });

  assert.equal(first.prompted, true);
  assert.equal(first.reason, 'requested');
  assert.equal(second.prompted, false);
  assert.equal(second.reason, 'not-first');
  assert.equal(third.prompted, false);
  assert.equal(third.reason, 'not-first');
  assert.equal(ctx.reviewCalls.length, 1);
  assert.equal(ctx.preferenceStore.get(ctx.api.FIRST_DEAL_KEY), '1');
  assert.equal(ctx.preferenceStore.get(ctx.api.LAST_PROMPT_KEY), '1000');
});

test('signed document within 90 days is throttled after a prior prompt', async () => {
  const ctx = loadReview();
  const start = Date.UTC(2026, 0, 1);
  await ctx.api.onPositiveMilestone('deal-completed', { now: start });
  const throttled = await ctx.api.onPositiveMilestone('document-signed', {
    now: start + 30 * DAY_MS,
  });
  assert.equal(throttled.prompted, false);
  assert.equal(throttled.reason, 'throttled');
  assert.equal(ctx.reviewCalls.length, 1);

  const later = await ctx.api.onPositiveMilestone('document-signed', {
    now: start + 90 * DAY_MS,
  });
  assert.equal(later.prompted, true);
  assert.equal(later.reason, 'requested');
  assert.equal(ctx.reviewCalls.length, 2);
});

test('never prompts on launch, after error, on web, or without the plugin', async () => {
  const launchCtx = loadReview();
  const launch = await launchCtx.api.onPositiveMilestone('deal-completed', { fromLaunch: true });
  assert.equal(launch.prompted, false);
  assert.equal(launch.reason, 'launch');
  assert.equal(launchCtx.reviewCalls.length, 0);

  const errorCtx = loadReview();
  errorCtx.api.markError();
  const afterError = await errorCtx.api.onPositiveMilestone('document-signed');
  assert.equal(afterError.prompted, false);
  assert.equal(afterError.reason, 'error');
  assert.equal(errorCtx.reviewCalls.length, 0);

  const webCtx = loadReview({
    Capacitor: {
      isNativePlatform: () => false,
      Plugins: {},
    },
    navigator: { userAgent: 'Mozilla/5.0' },
  });
  const web = await webCtx.api.onPositiveMilestone('deal-completed');
  assert.equal(web.prompted, false);
  assert.equal(web.reason, 'unavailable');

  const missingPlugin = loadReview({
    Capacitor: {
      isNativePlatform: () => true,
      Plugins: {
        Preferences: {
          get: async () => ({ value: null }),
          set: async () => {},
        },
      },
    },
  });
  const missing = await missingPlugin.api.onPositiveMilestone('deal-completed', { now: 5_000 });
  assert.equal(missing.prompted, false);
  assert.equal(missing.reason, 'plugin-unavailable');
});

test('start registers milestone listeners and does not request a review', () => {
  const ctx = loadReview();
  ctx.api.start();
  assert.equal(ctx.reviewCalls.length, 0);
  assert.equal(ctx.listeners.has('spv:positive-milestone'), true);
  assert.equal(ctx.listeners.has('error'), true);
});
