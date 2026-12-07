import { Pool } from 'pg';

import { GrowthOsEntitlementService } from 'src/engine/core-modules/growth-os/growth-os-entitlement.service';
import { parseGrowthOsEntitlementEvent } from 'src/engine/core-modules/growth-os/utils/parse-growth-os-entitlement-event.util';

const WS = '77777777-7777-4777-8777-777777777777';

const update = (
  version: number | null,
  eventId: string,
  status = 'active',
  createdAt = '2026-12-07T13:00:00Z',
) => {
  const parsed = parseGrowthOsEntitlementEvent(
    JSON.stringify({
      id: eventId,
      type: 'entitlement.updated',
      ...(version === null ? {} : { version }),
      createdAt,
      data: { workspaceId: WS, plan: 'growth', status },
    }),
  );

  if (!parsed.ok) throw new Error('bad fixture');

  return parsed.update;
};

// Unit level: a lost race (the guarded upsert wrote nothing) reports duplicate or stale, never throws.
describe('applyUpdate when the guarded upsert writes nothing', () => {
  const makeService = (afterRace: { lastEventId: string }) => {
    let reads = 0;
    const dataSource = {
      query: jest.fn(async (sql: string) => {
        if (sql.includes('SELECT * FROM')) {
          reads += 1;

          // first read: nothing stored yet (both racers saw this); second read: the winner's row
          return reads === 1
            ? []
            : [{ workspaceId: WS, version: 3, ...afterRace }];
        }

        return [];
      }),
    };

    return new GrowthOsEntitlementService(
      dataSource as never,
      { pushSeatCount: jest.fn() } as never,
    );
  };

  it('same event id won the race: duplicate', async () => {
    expect(
      await makeService({ lastEventId: 'evt_gos_acc_3' }).applyUpdate(
        update(3, 'evt_gos_acc_3'),
      ),
    ).toBe('duplicate');
  });

  it('a newer event won the race: stale', async () => {
    expect(
      await makeService({ lastEventId: 'evt_gos_acc_4' }).applyUpdate(
        update(3, 'evt_gos_acc_3'),
      ),
    ).toBe('stale');
  });
});

// Real Postgres (the SQL itself): runs when GROWTH_OS_TEST_PG_URL is set, e.g.
//   docker run -d --name gos-pg -p 127.0.0.1:55432:5432 -e POSTGRES_PASSWORD=test -e POSTGRES_DB=t postgres:16
//   GROWTH_OS_TEST_PG_URL=postgres://postgres:test@127.0.0.1:55432/t npx jest <this file>
const pgUrl = process.env.GROWTH_OS_TEST_PG_URL;
const describeWithPg = pgUrl ? describe : describe.skip;

describeWithPg('applyUpdate against Postgres: concurrent pushes', () => {
  // fake timers are global in this package; the pg driver needs real ones
  jest.useRealTimers();
  jest.setTimeout(30_000);
  let pool: Pool;
  let service: GrowthOsEntitlementService;
  const stored = async () =>
    (
      await pool.query(
        `SELECT * FROM core."growthOsPlanEntitlement" WHERE "workspaceId" = $1`,
        [WS],
      )
    ).rows[0];

  beforeAll(async () => {
    pool = new Pool({ connectionString: pgUrl, max: 10 });
    await pool.query(`CREATE SCHEMA IF NOT EXISTS core`);
    await pool.query(
      `CREATE TABLE IF NOT EXISTS core."workspace" ("id" uuid PRIMARY KEY, "createdAt" timestamptz NOT NULL DEFAULT now(), "deletedAt" timestamptz NULL)`,
    );
    service = new GrowthOsEntitlementService(
      {
        query: async (sql: string, params?: unknown[]) =>
          (await pool.query(sql, params)).rows,
      } as never,
      { pushSeatCount: jest.fn() } as never,
    );
    await service.ensureTable();
  });

  beforeEach(async () => {
    await pool.query(`DELETE FROM core."growthOsPlanEntitlement"`);
    await pool.query(
      `INSERT INTO core."workspace" ("id") VALUES ($1) ON CONFLICT DO NOTHING`,
      [WS],
    );
  });

  afterAll(async () => {
    await pool?.end();
  });

  it('the same event delivered 8 times at once (first push + Stripe-driven retries): one applied, the rest duplicate, nothing throws', async () => {
    const results = await Promise.all(
      Array.from({ length: 8 }, () =>
        service.applyUpdate(update(1, 'evt_gos_acc_1')),
      ),
    );

    expect(results.filter((r) => r === 'applied')).toHaveLength(1);
    expect(results.filter((r) => r === 'duplicate')).toHaveLength(7);
    expect((await stored()).lastEventId).toBe('evt_gos_acc_1');
  });

  it('two versions racing on a fresh workspace: the higher version always ends up stored', async () => {
    for (let round = 0; round < 10; round++) {
      await pool.query(`DELETE FROM core."growthOsPlanEntitlement"`);
      const results = await Promise.all([
        service.applyUpdate(update(2, 'evt_gos_acc_2', 'past_due')),
        service.applyUpdate(update(1, 'evt_gos_acc_1', 'trialing')),
        service.applyUpdate(update(2, 'evt_gos_acc_2', 'past_due')),
      ]);
      const row = await stored();

      expect(row.version).toBe(2);
      expect(row.status).toBe('past_due');
      expect(results).toContain('applied');
    }
  });

  it('an older version arriving after a newer one is stale and changes nothing', async () => {
    expect(await service.applyUpdate(update(5, 'evt_gos_acc_5'))).toBe(
      'applied',
    );
    expect(
      await service.applyUpdate(update(4, 'evt_gos_acc_4', 'canceled')),
    ).toBe('stale');
    expect((await stored()).status).toBe('active');
  });

  it('statusChangedAt is kept while the status stays the same', async () => {
    await service.applyUpdate(
      update(1, 'evt_1', 'active', '2026-12-01T00:00:00Z'),
    );
    await service.applyUpdate(
      update(2, 'evt_2', 'active', '2026-12-05T00:00:00Z'),
    );
    expect(new Date((await stored()).statusChangedAt).toISOString()).toBe(
      '2026-12-01T00:00:00.000Z',
    );
    await service.applyUpdate(
      update(3, 'evt_3', 'past_due', '2026-12-06T00:00:00Z'),
    );
    expect(new Date((await stored()).statusChangedAt).toISOString()).toBe(
      '2026-12-06T00:00:00.000Z',
    );
  });

  it('version-less (older mock) events are ordered by time', async () => {
    expect(
      await service.applyUpdate(
        update(null, 'evt_a', 'active', '2026-12-05T00:00:00Z'),
      ),
    ).toBe('applied');
    expect(
      await service.applyUpdate(
        update(null, 'evt_b', 'canceled', '2026-12-04T00:00:00Z'),
      ),
    ).toBe('stale');
    expect(
      await service.applyUpdate(
        update(null, 'evt_c', 'canceled', '2026-12-06T00:00:00Z'),
      ),
    ).toBe('applied');
  });
});
