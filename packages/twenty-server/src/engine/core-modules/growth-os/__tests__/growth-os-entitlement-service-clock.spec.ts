import { GrowthOsEntitlementService } from 'src/engine/core-modules/growth-os/growth-os-entitlement.service';
import { computeEffectiveEntitlement } from 'src/engine/core-modules/growth-os/utils/compute-effective-entitlement.util';

const WS = '88888888-8888-4888-8888-888888888888';
const base = {
  workspaceId: WS,
  workspaceCreatedAt: new Date('2026-12-07T00:00:00Z'),
  unpaidAccess: 'read_only' as const,
  aiMonthlyCap: 500,
};
const row = (o: Record<string, unknown>) => ({
  workspaceId: WS,
  plan: 'growth' as const,
  status: 'trialing' as const,
  seats: null,
  interval: null,
  trialEndsAt: new Date('2026-12-21T00:00:00Z'),
  currentPeriodEnd: null,
  statusChangedAt: null,
  featureOverrides: null,
  aiMonthlyCap: null,
  aiUsageCount: 0,
  aiUsagePeriod: null,
  lookupKey: null,
  version: 1,
  readOnly: null,
  graceUntil: null,
  updatedAt: new Date('2026-12-07T13:00:00Z'),
  syncedAt: null,
  ...o,
});
const at = (iso: string) => new Date(iso);

// hasSubscription = a paid subscription exists (T1-T29 on go.crm.: it was false once the plan was active).
describe('hasSubscription for every status the service can push', () => {
  const now = at('2026-12-10T00:00:00Z');
  const cases: [string, Record<string, unknown>, boolean, string][] = [
    [
      'active with lookupKey',
      {
        status: 'active',
        trialEndsAt: null,
        lookupKey: 'crm_growth_m',
        seats: 5,
      },
      true,
      'active',
    ],
    [
      'active without lookupKey (older push)',
      { status: 'active', trialEndsAt: null },
      true,
      'active',
    ],
    [
      'trialing with lookupKey (bought during the trial)',
      { lookupKey: 'crm_scale_y', plan: 'scale', seats: 12 },
      true,
      'trialing',
    ],
    ['trialing without lookupKey (card-free trial)', {}, false, 'trialing'],
    [
      'card-free trial expired (graceUntil set)',
      {
        trialEndsAt: at('2026-12-08T00:00:00Z'),
        graceUntil: at('2026-12-15T00:00:00Z'),
      },
      false,
      'trial_expired',
    ],
    [
      'past_due in the grace',
      {
        status: 'past_due',
        trialEndsAt: null,
        lookupKey: 'crm_growth_m',
        graceUntil: at('2026-12-14T00:00:00Z'),
        readOnly: false,
      },
      true,
      'past_due',
    ],
    [
      'past_due after the grace (read-only)',
      {
        status: 'past_due',
        trialEndsAt: null,
        lookupKey: 'crm_growth_m',
        graceUntil: at('2026-12-09T00:00:00Z'),
        readOnly: true,
      },
      true,
      'past_due',
    ],
    [
      'unpaid',
      { status: 'unpaid', trialEndsAt: null, lookupKey: 'crm_growth_m' },
      true,
      'unpaid',
    ],
    [
      'canceled',
      {
        status: 'canceled',
        trialEndsAt: null,
        currentPeriodEnd: at('2026-12-09T00:00:00Z'),
        graceUntil: at('2026-12-16T00:00:00Z'),
      },
      false,
      'canceled',
    ],
    [
      'canceled + read-only',
      { status: 'canceled', trialEndsAt: null, readOnly: true },
      false,
      'canceled',
    ],
  ];

  it.each(cases)('%s', (_name, stored, expected, status) => {
    const e = computeEffectiveEntitlement({
      ...base,
      now,
      stored: row(stored),
    });

    expect(e.status).toBe(status);
    expect(e.hasSubscription).toBe(expected);
  });

  it('no row at all (new workspace): no subscription', () => {
    expect(
      computeEffectiveEntitlement({ ...base, now, stored: null })
        .hasSubscription,
    ).toBe(false);
  });

  it('active keeps the purchased seats (isPaying unchanged)', () => {
    expect(
      computeEffectiveEntitlement({
        ...base,
        now,
        stored: row({ status: 'active', trialEndsAt: null, seats: 7 }),
      }).seatsPurchased,
    ).toBe(7);
  });
});

// T26: a Stripe test clock runs ahead of the wall clock; the service's fields decide, never Date.now().
describe('trial expiry follows the billing service, not the wall clock', () => {
  const wallNow = at('2026-12-07T14:00:00Z'); // the test clock has been advanced to 2026-12-22, the wall clock has not

  it('service pushed the expired trial (trialing + graceUntil) while the wall clock is before trialEndsAt: trial_expired', () => {
    const e = computeEffectiveEntitlement({
      ...base,
      now: wallNow,
      stored: row({ graceUntil: at('2026-12-28T00:00:00Z'), readOnly: false }),
    });

    expect(e).toMatchObject({
      status: 'trial_expired',
      isTrial: false,
      effectivePlan: 'starter',
      trialDaysLeft: null,
      isReadOnly: false,
    });
    expect(e.graceEndsAt?.toISOString()).toBe('2026-12-28T00:00:00.000Z');
  });

  it('service pushed canceled + readOnly after the grace: read-only, whatever the wall clock says', () => {
    const e = computeEffectiveEntitlement({
      ...base,
      now: wallNow,
      stored: row({
        status: 'canceled',
        readOnly: true,
        graceUntil: at('2026-12-28T00:00:00Z'),
      }),
    });

    expect(e).toMatchObject({
      status: 'canceled',
      isReadOnly: true,
      effectivePlan: 'starter',
    });
  });

  it('service confirmed "still trialing" after the wall-clock trial end (e.g. trial extended): stays trialing', () => {
    const e = computeEffectiveEntitlement({
      ...base,
      now: at('2026-12-21T12:00:00Z'),
      stored: row({ syncedAt: at('2026-12-21T11:00:00Z') }),
    });

    expect(e).toMatchObject({
      status: 'trialing',
      isTrial: true,
      trialDaysLeft: 0,
    });
  });

  it('no word from the service since the trial end: local fallback expires the trial', () => {
    const e = computeEffectiveEntitlement({
      ...base,
      now: at('2026-12-21T12:00:00Z'),
      stored: row({
        updatedAt: at('2026-12-10T00:00:00Z'),
        syncedAt: at('2026-12-15T00:00:00Z'),
      }),
    });

    expect(e.status).toBe('trial_expired');
  });

  it('mock / local rows (no version) keep the local clock', () => {
    const e = computeEffectiveEntitlement({
      ...base,
      now: at('2026-12-21T12:00:00Z'),
      stored: row({ version: null, syncedAt: at('2026-12-21T11:00:00Z') }),
    });

    expect(e.status).toBe('trial_expired');
  });

  it('a running trial with the wall clock before trialEndsAt is trialing', () => {
    expect(
      computeEffectiveEntitlement({ ...base, now: wallNow, stored: row({}) }),
    ).toMatchObject({ status: 'trialing', trialDaysLeft: 14 });
  });

  it('a plan bought in the trial is not expired by graceUntil-less pushes', () => {
    expect(
      computeEffectiveEntitlement({
        ...base,
        now: wallNow,
        stored: row({ lookupKey: 'crm_growth_m', seats: 3 }),
      }).status,
    ).toBe('trialing');
  });
});

describe('the entitlement service clock is injectable', () => {
  it('uses service.now() for the local fallback', async () => {
    const dataSource = {
      query: jest.fn(async (sql: string) => {
        if (sql.includes('SELECT * FROM')) return [row({ version: null })];
        if (sql.includes('SELECT "createdAt"'))
          return [{ createdAt: at('2026-12-07T00:00:00Z') }];

        return [];
      }),
    };
    const service = new GrowthOsEntitlementService(
      dataSource as never,
      { pushSeatCount: jest.fn() } as never,
    );

    service.now = () => at('2026-12-10T00:00:00Z');
    expect((await service.getEntitlement(WS, { skipCache: true })).status).toBe(
      'trialing',
    );
    service.now = () => at('2026-12-22T00:00:00Z');
    expect((await service.getEntitlement(WS, { skipCache: true })).status).toBe(
      'trial_expired',
    );
  });
});
