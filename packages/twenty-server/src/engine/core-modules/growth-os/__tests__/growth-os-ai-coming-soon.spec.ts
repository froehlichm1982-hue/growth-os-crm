import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { GROWTH_OS_PRICING } from 'twenty-shared/i18n';

import { GrowthOsEntitlementService } from 'src/engine/core-modules/growth-os/growth-os-entitlement.service';
import {
  GROWTH_OS_COMING_SOON_FEATURES,
  GROWTH_OS_PLAN_DEFINITIONS,
  GROWTH_OS_PLANS_ORDER,
  getGrowthOsLookupKey,
} from 'src/engine/core-modules/growth-os/growth-os-plan.constants';
import { buildGrowthOsCatalog } from 'src/engine/core-modules/growth-os/growth-os-plan.resolver';

// AI is listed on Scale but not available yet: "coming soon" wherever plans or features are listed,
// no way to use it, no checkout or upgrade path for it. Scale itself stays buyable.
const repoRoot = join(__dirname, '../../../../../../..');
const readRepoFile = (relativePath: string) =>
  readFileSync(join(repoRoot, relativePath), 'utf8');

describe('AI on Scale is "coming soon"', () => {
  it('only AI is coming soon', () => {
    expect([...GROWTH_OS_COMING_SOON_FEATURES]).toEqual(['ai']);
  });

  it('the plan catalog marks AI as coming soon and Scale stays purchasable at EUR 39 / 390', () => {
    const catalog = buildGrowthOsCatalog();

    expect(catalog.comingSoonFeatures).toEqual(['ai']);
    expect(catalog.featureLabels.ai).toBe('AI features (coming soon)');
    const scale = catalog.plans.find((plan) => plan.plan === 'scale');

    expect(scale?.priceMonthlyEur).toBe(39);
    expect(scale?.priceYearlyEur).toBe(390);
    expect(scale?.lookupKeys).toEqual({ month: 'crm_scale_m', year: 'crm_scale_y' });
    expect(getGrowthOsLookupKey('scale', 'year')).toBe('crm_scale_y');
    expect(GROWTH_OS_PLANS_ORDER).toContain('scale');
  });

  it('keeps the entitlement reserved for Scale (Starter and Growth have none)', () => {
    expect(GROWTH_OS_PLAN_DEFINITIONS.starter.features.ai).toBe(false);
    expect(GROWTH_OS_PLAN_DEFINITIONS.growth.features.ai).toBe(false);
    expect(GROWTH_OS_PLAN_DEFINITIONS.scale.features.ai).toBe(true);
  });

  it('the public price list says "AI features – coming soon" and never promises an AI allowance', () => {
    for (const entry of GROWTH_OS_PRICING.plans) {
      const text = [entry.tagline, ...entry.highlights].join(' | ');

      if (entry.plan === 'scale') {
        expect(entry.highlights).toContain('AI features – coming soon');
      }
      expect(text).not.toMatch(/AI assistant|allowance/i);
      for (const line of [entry.tagline, ...entry.highlights]) {
        if (/\bAI\b/.test(line)) expect(line).toMatch(/coming soon/i);
      }
    }
  });

  it('the plan card copy in the app matches (only "coming soon" lines mention AI)', () => {
    const lines = readRepoFile('packages/twenty-front/src/growth-os/plan/growthOsPlanCopy.ts')
      .split('\n')
      .filter((line) => /msg`/.test(line));

    expect(lines.some((line) => line.includes('AI features – coming soon'))).toBe(true);
    for (const line of lines) {
      if (/\bAI\b/.test(line)) expect(line).toMatch(/coming soon/i);
    }
  });

  it('the plan page has no AI checkout, buy or upgrade control', () => {
    const page = readRepoFile('packages/twenty-front/src/growth-os/plan/GrowthOsPlanPage.tsx');

    expect(page).not.toMatch(/openSession\([^)]*['"]ai['"]/);
    expect(page).not.toMatch(/(Upgrade|Buy|Choose|Get)[^`'"\n]*\bAI\b/);
    expect(page).not.toMatch(/\bAI\b[^`'"\n]*(Upgrade|Buy|checkout)/i);
  });

  describe('server', () => {
    const makeService = () =>
      new GrowthOsEntitlementService(
        { query: jest.fn() } as never,
        { pushSeatCount: jest.fn() } as never,
      );
    const saved = process.env.GROWTH_OS_ENTITLEMENTS_DISABLED;

    beforeEach(() => {
      delete process.env.GROWTH_OS_ENTITLEMENTS_DISABLED;
    });
    afterAll(() => {
      if (saved === undefined) delete process.env.GROWTH_OS_ENTITLEMENTS_DISABLED;
      else process.env.GROWTH_OS_ENTITLEMENTS_DISABLED = saved;
    });

    it('answers "coming soon" for AI, with no upgrade hint and no link to Plan & Billing', async () => {
      const service = makeService();
      const error = await service.assertFeature('ws', 'ai').catch((e: unknown) => e);

      expect(error).toMatchObject({
        response: {
          error: 'GROWTH_OS_PLAN_LIMIT',
          limit: 'aiComingSoon',
          message: 'AI features are coming soon. They are not available yet.',
        },
      });
      const message = (error as { response: { message: string } }).response.message;

      expect(message).not.toMatch(/Plan & Billing|Upgrade|Scale|included in/i);
    });

    it('an AI request is refused on every plan, Scale included (it never reaches the database)', async () => {
      const service = makeService();
      const query = jest.fn();

      (service as unknown as { coreDataSource: { query: jest.Mock } }).coreDataSource.query = query;
      await expect(service.consumeAiRequest('ws')).rejects.toMatchObject({
        response: { limit: 'aiComingSoon' },
      });
      expect(query).not.toHaveBeenCalled();
    });

    it('other features still point to their plan (Growth features are unchanged)', async () => {
      const service = makeService();

      jest
        .spyOn(service, 'getEntitlement')
        .mockResolvedValue({
          isReadOnly: false,
          effectivePlan: 'starter',
          features: { api: false },
        } as never);
      jest.spyOn(service, 'assertWritable').mockResolvedValue(undefined as never);
      await expect(service.assertFeature('ws', 'api')).rejects.toMatchObject({
        response: { limit: 'api', message: expect.stringContaining('Plan & Billing') },
      });
    });
  });
});
