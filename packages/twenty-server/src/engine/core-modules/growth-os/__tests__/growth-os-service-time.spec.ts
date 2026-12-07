import { GrowthOsBillingService } from 'src/engine/core-modules/growth-os/growth-os-billing.service';
import { GrowthOsEntitlementService } from 'src/engine/core-modules/growth-os/growth-os-entitlement.service';
import { computeEffectiveEntitlement } from 'src/engine/core-modules/growth-os/utils/compute-effective-entitlement.util';
import {
  growthOsDisplayNow,
  parseGrowthOsServiceTime,
} from 'src/engine/core-modules/growth-os/utils/growth-os-service-time.util';
import { parseGrowthOsEntitlementEvent } from 'src/engine/core-modules/growth-os/utils/parse-growth-os-entitlement-event.util';

// rc5: the billing service can add its clock (serviceTime; Stripe test clock in test mode) to a push.
// It only moves the trial DISPLAY (days left); access stays on the wall clock + the service's fields.
const WS = '99999999-9999-4999-8999-999999999999';
const at = (iso: string) => new Date(iso);
// Trial started 7 Dec 2026 20:15 Berlin -> ends 21 Dec 2026 20:15 Berlin (19:15Z).
const TRIAL_END = at('2026-12-21T19:15:00Z');
const WALL = at('2026-12-07T19:20:00Z'); // 7 Dec 20:20 Berlin
const PUSHED = at('2026-12-07T19:16:00Z'); // the push arrived (row updatedAt)
const base = {
  workspaceId: WS,
  workspaceCreatedAt: at('2026-12-07T19:15:00Z'),
  unpaidAccess: 'read_only' as const,
  aiMonthlyCap: 500,
};
const row = (o: Record<string, unknown> = {}) => ({
  workspaceId: WS,
  plan: 'growth' as const,
  status: 'trialing' as const,
  seats: null,
  interval: null,
  trialEndsAt: TRIAL_END,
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
  updatedAt: PUSHED,
  syncedAt: null,
  serviceTime: null,
  ...o,
});
const compute = (stored: ReturnType<typeof row> | null, now = WALL) =>
  computeEffectiveEntitlement({ ...base, now, stored });

const event = (
  extra: Record<string, unknown>,
  data: Record<string, unknown> = {},
) =>
  JSON.stringify({
    id: 'evt_gos_acc_1_3',
    type: 'entitlement.updated',
    version: 3,
    createdAt: '2026-12-07T19:16:00Z',
    ...extra,
    data: {
      workspaceId: WS,
      plan: 'growth',
      status: 'trialing',
      trialEndsAt: '2026-12-21T19:15:00Z',
      ...data,
    },
  });

describe('serviceTime in the push: parsed safely', () => {
  it("absent or null: no service time (today's behaviour)", () => {
    for (const body of [event({}), event({ serviceTime: null })]) {
      const parsed = parseGrowthOsEntitlementEvent(body, WALL);

      expect(parsed.ok && parsed.update.serviceTime).toBeNull();
      expect(parsed.ok && parsed.serviceTimeIgnored).toBeFalsy();
    }
  });

  it('top-level serviceTime (what the service sends), service_time and data.serviceTime are read', () => {
    for (const body of [
      event({ serviceTime: '2026-12-18T09:00:00Z' }),
      event({ service_time: '2026-12-18T09:00:00Z' }),
      event({}, { serviceTime: '2026-12-18T10:00:00+01:00' }),
    ]) {
      const parsed = parseGrowthOsEntitlementEvent(body, WALL);

      expect(parsed.ok && parsed.update.serviceTime?.toISOString()).toBe(
        '2026-12-18T09:00:00.000Z',
      );
    }
  });

  it.each([
    ['a date without time', '2026-12-18'],
    ['no time zone', '2026-12-18T09:00:00'],
    ['free text', 'tomorrow'],
    ['epoch number', 1797670800],
    ['object', { t: 1 }],
    ['impossible date', '2026-13-45T99:00:00Z'],
    ['years ahead', '2031-01-01T00:00:00Z'],
    ['years back', '2021-01-01T00:00:00Z'],
  ])(
    'unusable value (%s) is dropped, the push still applies',
    (_name, value) => {
      const parsed = parseGrowthOsEntitlementEvent(
        event({ serviceTime: value }),
        WALL,
      );

      expect(parsed.ok).toBe(true);
      expect(parsed.ok && parsed.update.serviceTime).toBeNull();
      expect(parsed.ok && parsed.serviceTimeIgnored).toBe(true);
      expect(parsed.ok && parsed.update.status).toBe('trialing');
    },
  );

  it('parseGrowthOsServiceTime: null/undefined -> null, sane ISO -> Date', () => {
    expect(parseGrowthOsServiceTime(undefined, WALL)).toBeNull();
    expect(parseGrowthOsServiceTime(null, WALL)).toBeNull();
    expect(parseGrowthOsServiceTime('2027-06-01T00:00:00.123Z', WALL)).toEqual(
      at('2027-06-01T00:00:00.123Z'),
    );
  });
});

describe('trial display: wall clock without a service time, service clock with one', () => {
  it('no service time: 14 days left on the start day, serviceTime null', () => {
    const e = compute(row());

    expect(e.trialDaysLeft).toBe(14);
    expect(e.serviceTime).toBeNull();
  });

  it('no row yet (new workspace): unchanged', () => {
    expect(compute(null).trialDaysLeft).toBe(14);
  });

  it('test clock moved to 18 Dec: 3 days left although the wall clock says 7 Dec', () => {
    const e = compute(row({ serviceTime: at('2026-12-18T09:00:00Z') }));

    expect(e.trialDaysLeft).toBe(3);
    expect(e.serviceTime).toEqual(at('2026-12-18T09:00:00Z'));
    expect(e.trialEndsAt).toEqual(TRIAL_END);
  });

  it('Berlin calendar days: 19 Dec 23:30Z is 20 Dec in Berlin -> 1 day left (UTC would say 2)', () => {
    expect(
      compute(row({ serviceTime: at('2026-12-19T23:30:00Z') })).trialDaysLeft,
    ).toBe(1);
    expect(
      compute(row({ serviceTime: at('2026-12-19T22:30:00Z') })).trialDaysLeft,
    ).toBe(2);
  });

  it('service time ~ arrival time (live mode / clock not moved): the wall clock counts on', () => {
    const stored = row({ serviceTime: at('2026-12-07T19:16:30Z') });

    expect(compute(stored).trialDaysLeft).toBe(14);
    expect(compute(stored, at('2026-12-10T10:00:00Z')).trialDaysLeft).toBe(11);
    expect(compute(stored).serviceTime).toBeNull();
  });

  it('a stored service time that is no longer sane (years old) is ignored', () => {
    expect(
      compute(row({ serviceTime: at('2020-01-01T00:00:00Z') })).trialDaysLeft,
    ).toBe(14);
  });

  it('service time past the trial end while the service has not ended it: 0 days left, still the same access', () => {
    const e = compute(row({ serviceTime: at('2026-12-22T09:00:00Z') }));

    expect(e.trialDaysLeft).toBe(0);
    expect(e.status).toBe('trialing');
    expect(e.isReadOnly).toBe(false);
  });

  it("bought during the trial (billing starts at trial end): the date stays the service's trialEndsAt", () => {
    const e = compute(
      row({
        lookupKey: 'crm_growth_m',
        seats: 5,
        serviceTime: at('2026-12-18T09:00:00Z'),
      }),
    );

    expect(e.hasSubscription).toBe(true);
    expect(e.trialEndsAt).toEqual(TRIAL_END);
    expect(e.trialDaysLeft).toBe(3);
  });
});

describe('the service time can never extend access', () => {
  it('wall clock past the trial end, service time before it: still trial_expired (no days left shown)', () => {
    const wallLater = at('2026-12-23T10:00:00Z');
    const e = compute(
      row({
        serviceTime: at('2026-12-10T10:00:00Z'),
        updatedAt: PUSHED,
      }),
      wallLater,
    );

    expect(e.status).toBe('trial_expired');
    expect(e.effectivePlan).toBe('starter');
    expect(e.isTrial).toBe(false);
    expect(e.trialDaysLeft).toBeNull();
  });

  it('wall clock past the grace: read-only although the service time is inside the grace', () => {
    const e = compute(
      row({
        serviceTime: at('2026-12-24T10:00:00Z'),
        updatedAt: PUSHED,
      }),
      at('2027-01-05T10:00:00Z'),
    );

    expect(e.status).toBe('trial_expired');
    expect(e.isReadOnly).toBe(true);
  });

  it('past_due / read-only from the service stays read-only whatever the service time', () => {
    const e = compute(
      row({
        status: 'past_due',
        trialEndsAt: null,
        lookupKey: 'crm_growth_m',
        readOnly: true,
        graceUntil: at('2026-12-06T00:00:00Z'),
        serviceTime: at('2026-11-01T00:00:00Z'),
      }),
    );

    expect(e.isReadOnly).toBe(true);
    expect(e.trialDaysLeft).toBeNull();
  });

  it('canceled: grace from the wall clock / service grace, not from the service time', () => {
    const withTime = compute(
      row({
        status: 'canceled',
        trialEndsAt: null,
        graceUntil: at('2026-12-10T00:00:00Z'),
        serviceTime: at('2026-11-20T00:00:00Z'),
      }),
      at('2026-12-11T00:00:00Z'),
    );
    const without = compute(
      row({
        status: 'canceled',
        trialEndsAt: null,
        graceUntil: at('2026-12-10T00:00:00Z'),
      }),
      at('2026-12-11T00:00:00Z'),
    );

    expect(withTime.isReadOnly).toBe(without.isReadOnly);
    expect(withTime.graceEndsAt).toEqual(without.graceEndsAt);
    expect(withTime.effectivePlan).toBe(without.effectivePlan);
  });
});

describe('growthOsDisplayNow', () => {
  it('falls back to the wall clock for null, invalid or arrival-time values', () => {
    expect(
      growthOsDisplayNow({
        serviceTime: null,
        receivedAt: PUSHED,
        wallNow: WALL,
      }),
    ).toBe(WALL);
    expect(
      growthOsDisplayNow({
        serviceTime: 'garbage',
        receivedAt: PUSHED,
        wallNow: WALL,
      }),
    ).toBe(WALL);
    expect(
      growthOsDisplayNow({
        serviceTime: at('2026-12-07T19:20:00Z'),
        receivedAt: PUSHED,
        wallNow: WALL,
      }),
    ).toBe(WALL);
    expect(
      growthOsDisplayNow({
        serviceTime: at('2026-12-15T00:00:00Z'),
        receivedAt: null,
        wallNow: WALL,
      }),
    ).toEqual(at('2026-12-15T00:00:00Z'));
  });
});

describe('storage and reconcile', () => {
  it('applyUpdate writes the service time (and null when the push has none)', async () => {
    const calls: unknown[][] = [];
    const dataSource = {
      query: jest.fn(async (sql: string, params?: unknown[]) => {
        if (sql.includes('INSERT INTO')) {
          calls.push(params ?? []);
          return [{ workspaceId: WS }];
        }

        return [];
      }),
    };
    const service = new GrowthOsEntitlementService(
      dataSource as never,
      {} as never,
    );

    for (const [body, expected] of [
      [
        event({ serviceTime: '2026-12-18T09:00:00Z' }),
        at('2026-12-18T09:00:00Z'),
      ],
      [event({ id: 'evt_gos_acc_1_4', version: 4 }), null],
    ] as const) {
      const parsed = parseGrowthOsEntitlementEvent(body, WALL);

      if (!parsed.ok) throw new Error('bad fixture');
      expect(await service.applyUpdate(parsed.update)).toBe('applied');
      const last = calls[calls.length - 1];

      expect(last[last.length - 1]).toEqual(expected);
    }
    const insert = dataSource.query.mock.calls.find(([sql]) =>
      sql.includes('INSERT INTO'),
    )?.[0] as string;

    expect(insert).toContain('"serviceTime" = EXCLUDED."serviceTime"');
  });

  it('ensureTable adds the serviceTime column idempotently (no migration)', async () => {
    const sql: string[] = [];
    const service = new GrowthOsEntitlementService(
      {
        query: jest.fn(async (q: string) => {
          sql.push(q);
          return [];
        }),
      } as never,
      {} as never,
    );

    await service.ensureTable();
    expect(
      sql.some((q) =>
        /ADD COLUMN IF NOT EXISTS "serviceTime" timestamptz NULL/.test(q),
      ),
    ).toBe(true);
  });

  it('reconcile passes a serviceTime from GET /v1/entitlements on (when the service sends one)', async () => {
    const applyUpdate = jest.fn().mockResolvedValue('applied');
    const entitlements = {
      getSyncedAt: jest.fn().mockResolvedValue(null),
      getBillingAccount: jest.fn().mockResolvedValue({ accountId: 'acc_1' }),
      markSynced: jest.fn().mockResolvedValue(undefined),
      applyUpdate,
    };
    const request = jest.fn().mockResolvedValue({
      version: 5,
      serviceTime: new Date(Date.now() + 5 * 86_400_000).toISOString(),
      data: { workspaceId: WS, plan: 'growth', status: 'trialing' },
    });
    const service = new GrowthOsBillingService(
      { isLive: () => true, request } as never,
      entitlements as never,
    );

    expect(await service.reconcile(WS)).toBe('reconciled');
    expect(applyUpdate.mock.calls[0][0].serviceTime).toBeInstanceOf(Date);

    request.mockResolvedValueOnce({
      version: 6,
      data: { workspaceId: WS, plan: 'growth', status: 'trialing' },
    });
    await service.reconcile(WS);
    expect(applyUpdate.mock.calls[1][0].serviceTime).toBeNull();
  });
});

describe('access fields are identical with and without a service time', () => {
  const states: Record<string, unknown>[] = [
    {},
    { lookupKey: 'crm_scale_y', plan: 'scale', seats: 12 },
    { graceUntil: at('2026-12-28T19:15:00Z') },
    { readOnly: true, graceUntil: at('2026-12-28T19:15:00Z') },
    {
      status: 'active',
      trialEndsAt: null,
      lookupKey: 'crm_growth_m',
      seats: 5,
    },
    {
      status: 'past_due',
      trialEndsAt: null,
      lookupKey: 'crm_growth_m',
      graceUntil: at('2026-12-14T00:00:00Z'),
      readOnly: false,
    },
    {
      status: 'canceled',
      trialEndsAt: null,
      currentPeriodEnd: at('2026-12-09T00:00:00Z'),
    },
    { status: 'unpaid', trialEndsAt: null, lookupKey: 'crm_growth_m' },
  ];
  const walls = [
    '2026-12-07T19:20:00Z',
    '2026-12-20T12:00:00Z',
    '2026-12-22T12:00:00Z',
    '2027-01-10T12:00:00Z',
  ].map(at);
  const serviceTimes = [
    '2026-11-01T00:00:00Z',
    '2026-12-18T09:00:00Z',
    '2026-12-30T00:00:00Z',
    '2027-03-01T00:00:00Z',
  ].map(at);
  const access = (e: ReturnType<typeof compute>) => ({
    status: e.status,
    effectivePlan: e.effectivePlan,
    isReadOnly: e.isReadOnly,
    graceEndsAt: e.graceEndsAt,
    seatsAllowed: e.seatsAllowed,
    features: e.features,
    hasSubscription: e.hasSubscription,
    trialEndsAt: e.trialEndsAt,
  });

  it.each(states.map((s) => [JSON.stringify(s), s]))('%s', (_name, state) => {
    for (const wall of walls) {
      const without = access(
        compute(row(state as Record<string, unknown>), wall),
      );

      for (const serviceTime of serviceTimes) {
        expect(
          access(
            compute(
              row({ ...(state as Record<string, unknown>), serviceTime }),
              wall,
            ),
          ),
        ).toEqual(without);
      }
    }
  });
});
