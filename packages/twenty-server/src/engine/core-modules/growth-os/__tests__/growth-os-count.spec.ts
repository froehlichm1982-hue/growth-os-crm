import { growthOsCount } from 'src/engine/core-modules/growth-os/growth-os-plan.exception';

// rc6: limit messages agree with their number ("1 pipeline", not "1 pipelines").
describe('growthOsCount', () => {
  it('uses the singular for exactly one', () => {
    expect(growthOsCount(1, 'pipeline', 'pipelines')).toBe('1 pipeline');
    expect(growthOsCount(1, 'seat', 'seats')).toBe('1 seat');
  });

  it('uses the plural otherwise', () => {
    expect(growthOsCount(0, 'pipeline', 'pipelines')).toBe('0 pipelines');
    expect(growthOsCount(3, 'seat', 'seats')).toBe('3 seats');
    expect(growthOsCount(10, 'custom field', 'custom fields')).toBe(
      '10 custom fields',
    );
  });
});
