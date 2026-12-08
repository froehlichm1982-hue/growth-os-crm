import { GrowthOsBillingService } from 'src/engine/core-modules/growth-os/growth-os-billing.service';
import { computeEffectiveEntitlement } from 'src/engine/core-modules/growth-os/utils/compute-effective-entitlement.util';
import { parseGrowthOsEntitlementEvent } from 'src/engine/core-modules/growth-os/utils/parse-growth-os-entitlement-event.util';

// rc6: data.currentPeriodEnd (next billing date) is validated strictly (ISO with a zone, within 3 years),
// stored and returned; the plan page shows it for active plans. Display only.
const WS = '66666666-6666-4666-8666-666666666666';
const WALL = new Date('2026-12-19T22:10:00Z');
const event = (
  data: Record<string, unknown>,
  extra: Record<string, unknown> = {},
) =>
  JSON.stringify({
    id: 'evt_gos_acc_9_2',
    type: 'entitlement.updated',
    version: 2,
    createdAt: '2026-12-19T22:06:56Z',
    ...extra,
    data: {
      workspaceId: WS,
      plan: 'growth',
      status: 'active',
      seats: 5,
      interval: 'month',
      lookupKey: 'crm_growth_m',
      ...data,
    },
  });

describe('data.currentPeriodEnd in the push', () => {
  it('ISO Z value (what the service sends) is kept', () => {
    const parsed = parseGrowthOsEntitlementEvent(
      event({ currentPeriodEnd: '2027-01-19T22:06:56Z' }),
      WALL,
    );

    expect(parsed.ok && parsed.update.currentPeriodEnd?.toISOString()).toBe(
      '2027-01-19T22:06:56.000Z',
    );
    expect(parsed.ok && parsed.ignoredFields).toBeUndefined();
  });

  it('absent / null: null, nothing ignored', () => {
    for (const body of [event({}), event({ currentPeriodEnd: null })]) {
      const parsed = parseGrowthOsEntitlementEvent(body, WALL);

      expect(parsed.ok && parsed.update.currentPeriodEnd).toBeNull();
      expect(parsed.ok && parsed.ignoredFields).toBeUndefined();
    }
  });

  it.each([
    ['no zone', '2027-01-19T22:06:56'],
    ['date only', '2027-01-19'],
    ['text', 'next month'],
    ['epoch', 1800000000],
    ['impossible', '2027-02-31T25:00:00Z'],
    ['years ahead', '2035-01-01T00:00:00Z'],
    ['years back', '2020-01-01T00:00:00Z'],
  ])('unusable (%s): dropped, the push still applies', (_n, value) => {
    const parsed = parseGrowthOsEntitlementEvent(
      event({ currentPeriodEnd: value }),
      WALL,
    );

    expect(parsed.ok).toBe(true);
    expect(parsed.ok && parsed.update.currentPeriodEnd).toBeNull();
    expect(parsed.ok && parsed.ignoredFields).toEqual(['currentPeriodEnd']);
    expect(parsed.ok && parsed.update.status).toBe('active');
    expect(parsed.ok && parsed.update.seats).toBe(5);
  });

  it('both serviceTime and currentPeriodEnd unusable: both names listed', () => {
    const parsed = parseGrowthOsEntitlementEvent(
      event({ currentPeriodEnd: 'x' }, { serviceTime: 'y' }),
      WALL,
    );

    expect(parsed.ok && parsed.ignoredFields).toEqual([
      'serviceTime',
      'currentPeriodEnd',
    ]);
  });
});

describe('currentPeriodEnd never changes access for running plans', () => {
  const base = {
    workspaceId: WS,
    workspaceCreatedAt: new Date('2026-11-01T00:00:00Z'),
    unpaidAccess: 'read_only' as const,
    aiMonthlyCap: 500,
  };
  const row = (o: Record<string, unknown>) => ({
    workspaceId: WS,
    plan: 'growth' as const,
    status: 'active' as const,
    seats: 5,
    interval: 'month' as const,
    trialEndsAt: null,
    currentPeriodEnd: null,
    statusChangedAt: null,
    featureOverrides: null,
    aiMonthlyCap: null,
    aiUsageCount: 0,
    aiUsagePeriod: null,
    lookupKey: 'crm_growth_m',
    version: 2,
    readOnly: null,
    graceUntil: null,
    updatedAt: WALL,
    syncedAt: null,
    serviceTime: null,
    ...o,
  });
  const access = (e: ReturnType<typeof computeEffectiveEntitlement>) => ({
    status: e.status,
    effectivePlan: e.effectivePlan,
    isReadOnly: e.isReadOnly,
    graceEndsAt: e.graceEndsAt,
    seatsAllowed: e.seatsAllowed,
    features: e.features,
    hasSubscription: e.hasSubscription,
    trialDaysLeft: e.trialDaysLeft,
  });

  it.each([
    ['active', {}],
    ['active, cancel at period end', { cancelAtPeriodEnd: true }],
    [
      'past_due in the grace',
      {
        status: 'past_due',
        graceUntil: new Date('2026-12-25T00:00:00Z'),
        readOnly: false,
      },
    ],
    [
      'trialing with a plan bought',
      { status: 'trialing', trialEndsAt: new Date('2026-12-28T00:00:00Z') },
    ],
    [
      'card-free trial',
      {
        status: 'trialing',
        lookupKey: null,
        seats: null,
        trialEndsAt: new Date('2026-12-28T00:00:00Z'),
      },
    ],
  ])('%s', (_n, state) => {
    for (const now of [WALL, new Date('2027-01-25T00:00:00Z')]) {
      const without = compute(row(state), now);

      for (const currentPeriodEnd of [
        new Date('2027-01-19T22:06:56Z'),
        new Date('2026-12-01T00:00:00Z'),
        new Date('2027-12-19T00:00:00Z'),
      ]) {
        const e = compute(row({ ...state, currentPeriodEnd }), now);

        expect(access(e)).toEqual(access(without));
        expect(e.currentPeriodEnd).toEqual(currentPeriodEnd);
      }
    }
  });

  function compute(stored: ReturnType<typeof row>, now: Date) {
    return computeEffectiveEntitlement({ ...base, now, stored });
  }
});

describe('reconcile picks up the top-level serviceTime of GET /v1/entitlements', () => {
  const make = (outcome: 'applied' | 'duplicate') => {
    const entitlements = {
      getSyncedAt: jest.fn().mockResolvedValue(null),
      getBillingAccount: jest.fn().mockResolvedValue({ accountId: 'acc_9' }),
      markSynced: jest.fn().mockResolvedValue(undefined),
      applyUpdate: jest.fn().mockResolvedValue(outcome),
      refreshServiceTime: jest.fn().mockResolvedValue(undefined),
    };
    const serviceTime = new Date(Date.now() + 4 * 86_400_000)
      .toISOString()
      .replace(/\.\d+Z$/, 'Z');
    // Shape of the service's answer (docs/API.md "Service time"): {version, data, entitlement, serviceTime}
    const request = jest
      .fn()
      .mockResolvedValue({
        version: 2,
        data: {
          workspaceId: WS,
          plan: 'growth',
          status: 'active',
          currentPeriodEnd: '2027-01-19T22:06:56Z',
        },
        entitlement: {},
        serviceTime,
      });

    return {
      entitlements,
      serviceTime,
      service: new GrowthOsBillingService(
        { isLive: () => true, request } as never,
        entitlements as never,
      ),
    };
  };

  it('a newer version: applied with serviceTime and currentPeriodEnd', async () => {
    const { entitlements, serviceTime, service } = make('applied');

    await service.reconcile(WS);
    const update = entitlements.applyUpdate.mock.calls[0][0];

    expect(update.serviceTime.toISOString().replace(/\.\d+Z$/, 'Z')).toBe(
      serviceTime,
    );
    expect(update.currentPeriodEnd.toISOString()).toBe(
      '2027-01-19T22:06:56.000Z',
    );
    expect(entitlements.refreshServiceTime).not.toHaveBeenCalled();
  });

  it('the same version as the last push (duplicate): only the display clock is refreshed', async () => {
    const { entitlements, serviceTime, service } = make('duplicate');

    await service.reconcile(WS);
    const [ws, eventId, time] = entitlements.refreshServiceTime.mock.calls[0];

    expect(ws).toBe(WS);
    expect(eventId).toBe('evt_gos_acc_9_2');
    expect((time as Date).toISOString().replace(/\.\d+Z$/, 'Z')).toBe(
      serviceTime,
    );
  });
});
