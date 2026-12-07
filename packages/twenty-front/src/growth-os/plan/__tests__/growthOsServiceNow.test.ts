import {
  growthOsDaysUntil,
  growthOsServiceNow,
} from '~/growth-os/plan/useGrowthOsBillingSession';

// rc5: day counts shown in the front follow the billing service clock (serviceTime) when the plan
// carries one, else real time.
describe('growthOsServiceNow', () => {
  it('null / absent / unparsable: real time', () => {
    const before = Date.now();

    for (const value of [null, undefined, '', 'garbage']) {
      const now = growthOsServiceNow(value);

      expect(now).toBeGreaterThanOrEqual(before);
      expect(now).toBeLessThanOrEqual(Date.now());
    }
  });

  it('set: the service clock', () => {
    expect(growthOsServiceNow('2026-12-18T09:00:00Z')).toBe(
      Date.parse('2026-12-18T09:00:00Z'),
    );
    expect(
      growthOsDaysUntil(
        '2026-12-21T19:15:00Z',
        growthOsServiceNow('2026-12-18T09:00:00Z'),
      ),
    ).toBe(4);
  });
});
