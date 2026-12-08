import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  GROWTH_OS_PRICING,
  GROWTH_OS_PRICING_AI_HIGHLIGHT,
} from 'twenty-shared/i18n';

import { GrowthOsEntitlementService } from 'src/engine/core-modules/growth-os/growth-os-entitlement.service';
import {
  GROWTH_OS_PLAN_DEFINITIONS,
  GROWTH_OS_PLANS_ORDER,
  getGrowthOsLookupKey,
  getGrowthOsVisibleFeatures,
} from 'src/engine/core-modules/growth-os/growth-os-plan.constants';
import {
  buildGrowthOsCatalog,
  GrowthOsPlanResolver,
} from 'src/engine/core-modules/growth-os/growth-os-plan.resolver';

// Markus, Dec 2026: no "coming soon" anywhere; AI is only mentioned once it is actually offered.
// GROWTH_OS_AI_ENABLED (default false) keeps it switchable: false = no AI in the UI or catalog and
// AI requests refused; true = the Scale line is back and AI is allowed on Scale.
const repoRoot = join(__dirname, '../../../../../../..');
const readRepoFile = (relativePath: string) =>
  readFileSync(join(repoRoot, relativePath), 'utf8');
const AI_WORD = /\bAI\b|\bKI\b|KI-|coming soon|bald verfügbar/i;

const withAiFlag = (value: string | undefined) => {
  const saved = process.env.GROWTH_OS_AI_ENABLED;

  beforeEach(() => {
    if (value === undefined) delete process.env.GROWTH_OS_AI_ENABLED;
    else process.env.GROWTH_OS_AI_ENABLED = value;
    delete process.env.GROWTH_OS_ENTITLEMENTS_DISABLED;
  });
  afterEach(() => {
    if (saved === undefined) delete process.env.GROWTH_OS_AI_ENABLED;
    else process.env.GROWTH_OS_AI_ENABLED = saved;
  });
};

const makeService = () =>
  new GrowthOsEntitlementService(
    { query: jest.fn() } as never,
    { pushSeatCount: jest.fn() } as never,
  );

const scaleEntitlement = {
  plan: 'scale',
  effectivePlan: 'scale',
  status: 'active',
  isTrial: false,
  trialEndsAt: null,
  trialDaysLeft: null,
  graceEndsAt: null,
  isReadOnly: false,
  cancelAtPeriodEnd: false,
  hasSubscription: true,
  interval: 'month',
  currentPeriodEnd: null,
  seatsAllowed: null,
  maxPipelines: null,
  maxCustomFieldsPerObject: null,
  apiRequestsPerMinute: 300,
  aiMonthlyCap: 500,
  features: { ...GROWTH_OS_PLAN_DEFINITIONS.scale.features },
};

const planQuery = async () => {
  const entitlementService = {
    getEntitlement: jest.fn().mockResolvedValue(scaleEntitlement),
    getUsage: jest
      .fn()
      .mockResolvedValue({ seatsUsed: 1, pendingInvitations: 0, pipelines: 1 }),
  };
  const billing = {
    ensureAccountSoon: jest.fn(),
    reconcileSoon: jest.fn(),
    syncContactSoon: jest.fn(),
  };
  const resolver = new GrowthOsPlanResolver(
    entitlementService as never,
    billing as never,
    {} as never,
  );

  return resolver.growthOsPlan({ id: 'ws' } as never);
};

describe('static copy never mentions AI or "coming soon"', () => {
  it('public price list (twenty-shared): no AI, no coming soon; Scale stays at EUR 39 / 390', () => {
    for (const entry of GROWTH_OS_PRICING.plans) {
      expect([entry.tagline, ...entry.highlights].join(' | ')).not.toMatch(
        AI_WORD,
      );
    }
    const scale = GROWTH_OS_PRICING.plans.find(
      (entry) => entry.plan === 'scale',
    );

    expect([scale?.priceMonthlyEur, scale?.priceYearlyEur]).toEqual([39, 390]);
    expect(GROWTH_OS_PRICING_AI_HIGHLIGHT).toBe('AI features');
  });

  it('plan card copy: AI only in the separate, flag-gated line; nowhere "coming soon"', () => {
    const copy = readRepoFile(
      'packages/twenty-front/src/growth-os/plan/growthOsPlanCopy.ts',
    );
    const highlightLines = copy
      .split('GROWTH_OS_PLAN_AI_HIGHLIGHT')[0]
      .split('\n')
      .filter((line) => /msg`/.test(line));

    expect(highlightLines.length).toBeGreaterThan(5);
    for (const line of highlightLines) expect(line).not.toMatch(AI_WORD);
    expect(copy).toMatch(
      /GROWTH_OS_PLAN_AI_HIGHLIGHT: MessageDescriptor = msg`AI features`/,
    );
    expect(copy).not.toMatch(/coming soon/i);
  });

  it('the plan page shows the AI line only when the server catalog lists ai, and has no AI checkout', () => {
    const page = readRepoFile(
      'packages/twenty-front/src/growth-os/plan/GrowthOsPlanPage.tsx',
    );

    expect(page).toMatch(
      /isAiListed = plan\?\.catalog\.featureLabels\.ai !== undefined/,
    );
    expect(page).toMatch(
      /isAiListed &&[\s\S]{0,200}features\.ai === true[\s\S]{0,80}GROWTH_OS_PLAN_AI_HIGHLIGHT/,
    );
    expect(page).not.toMatch(/openSession\([^)]*['"]ai['"]/);
    expect(page).not.toMatch(/coming soon/i);
  });

  it('translations: DE says "KI-Funktionen" (du-neutral), no locale keeps "coming soon" for AI', () => {
    const de = readRepoFile('packages/twenty-front/src/locales/de-DE.po');

    expect(de).toMatch(/msgid "AI features"\nmsgstr "KI-Funktionen"/);
    expect(de).not.toMatch(/AI features – coming soon|bald verfügbar"/);
    expect(
      readRepoFile('packages/twenty-front/src/locales/generated/de-DE.ts'),
    ).toContain('KI-Funktionen');
  });

  it('Scale keeps the AI entitlement in the definitions (for when it ships)', () => {
    expect(GROWTH_OS_PLAN_DEFINITIONS.starter.features.ai).toBe(false);
    expect(GROWTH_OS_PLAN_DEFINITIONS.growth.features.ai).toBe(false);
    expect(GROWTH_OS_PLAN_DEFINITIONS.scale.features.ai).toBe(true);
    expect(getGrowthOsLookupKey('scale', 'year')).toBe('crm_scale_y');
    expect(GROWTH_OS_PLANS_ORDER).toContain('scale');
  });
});

describe.each([[undefined], ['false'], ['1'], ['TRUE']])(
  'GROWTH_OS_AI_ENABLED=%s (AI off)',
  (value) => {
    withAiFlag(value);

    it('catalog has no ai key anywhere and no "coming soon"', () => {
      const catalog = buildGrowthOsCatalog();
      const json = JSON.stringify(catalog);

      expect(catalog.featureLabels).not.toHaveProperty('ai');
      for (const plan of catalog.plans)
        expect(plan.features).not.toHaveProperty('ai');
      expect(json).not.toMatch(AI_WORD);
      expect(json).not.toMatch(/"ai"|comingSoon/);
      expect(
        catalog.plans.find((plan) => plan.plan === 'scale')?.lookupKeys,
      ).toEqual({ month: 'crm_scale_m', year: 'crm_scale_y' });
    });

    it('growthOsPlan answer: no ai feature, AI cap 0, catalog without ai', async () => {
      const answer = await planQuery();

      expect(answer.features).not.toHaveProperty('ai');
      expect(answer.aiMonthlyCap).toBe(0);
      expect(JSON.stringify(answer.catalog)).not.toMatch(/"ai"|\bAI\b/);
    });

    it('visible features exclude ai', () => {
      expect(getGrowthOsVisibleFeatures(false)).not.toContain('ai');
    });

    it('an AI request is refused on every plan with a neutral message, before any database read', async () => {
      const service = makeService();
      const query = jest.fn();

      (
        service as unknown as { coreDataSource: { query: jest.Mock } }
      ).coreDataSource.query = query;
      const error = await service
        .consumeAiRequest('ws')
        .catch((e: unknown) => e);

      expect(error).toMatchObject({
        response: {
          error: 'GROWTH_OS_PLAN_LIMIT',
          limit: 'featureUnavailable',
          message: 'This feature is not available.',
        },
      });
      expect(
        (error as { response: { message: string } }).response.message,
      ).not.toMatch(/\bAI\b|coming soon|Plan & Billing|Upgrade|Scale/i);
      expect(query).not.toHaveBeenCalled();
    });

    it('other features still point to their plan', async () => {
      const service = makeService();

      jest.spyOn(service, 'getEntitlement').mockResolvedValue({
        isReadOnly: false,
        effectivePlan: 'starter',
        features: { api: false },
      } as never);
      jest
        .spyOn(service, 'assertWritable')
        .mockResolvedValue(undefined as never);
      await expect(service.assertFeature('ws', 'api')).rejects.toMatchObject({
        response: {
          limit: 'api',
          message: expect.stringContaining('Plan & Billing'),
        },
      });
    });
  },
);

describe('GROWTH_OS_AI_ENABLED=true (AI on, later)', () => {
  withAiFlag('true');

  it('catalog lists ai with its label, on Scale only', () => {
    const catalog = buildGrowthOsCatalog();

    expect(catalog.featureLabels.ai).toBe('AI features');
    expect(
      Object.fromEntries(
        catalog.plans.map((plan) => [plan.plan, plan.features.ai]),
      ),
    ).toEqual({ starter: false, growth: false, scale: true });
    expect(JSON.stringify(catalog)).not.toMatch(/coming soon/i);
  });

  it('growthOsPlan answer: Scale has ai and its cap', async () => {
    const answer = await planQuery();

    expect(answer.features.ai).toBe(true);
    expect(answer.aiMonthlyCap).toBe(500);
  });

  it('Scale may use AI (the request goes through to the usage counter)', async () => {
    const service = makeService();
    const query = jest.fn().mockResolvedValue([{ aiUsageCount: 1 }]);

    (
      service as unknown as { coreDataSource: { query: jest.Mock } }
    ).coreDataSource.query = query;
    jest
      .spyOn(service, 'getEntitlement')
      .mockResolvedValue({ ...scaleEntitlement } as never);
    jest.spyOn(service, 'assertWritable').mockResolvedValue(undefined as never);
    await expect(service.consumeAiRequest('ws')).resolves.not.toThrow();
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('"aiUsageCount"'),
      expect.any(Array),
    );
  });

  it('Growth gets the normal "included in Scale" answer, not "unavailable"', async () => {
    const service = makeService();

    jest.spyOn(service, 'getEntitlement').mockResolvedValue({
      isReadOnly: false,
      effectivePlan: 'growth',
      features: { ai: false },
    } as never);
    jest.spyOn(service, 'assertWritable').mockResolvedValue(undefined as never);
    await expect(service.assertFeature('ws', 'ai')).rejects.toMatchObject({
      response: {
        limit: 'ai',
        message: expect.stringContaining('AI features are included in Scale'),
      },
    });
  });
});
