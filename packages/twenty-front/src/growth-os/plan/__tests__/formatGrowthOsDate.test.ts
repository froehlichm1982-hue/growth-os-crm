import { formatGrowthOsDate } from '~/growth-os/plan/useGrowthOsPlan';

// QA rc2: trial created 7 Dec 2026 20:15 Berlin ends 21 Dec 20:15 Berlin (19:15Z). A browser east
// of UTC+4:45 used to read that as 22 Dec next to "14 days left".
describe('formatGrowthOsDate', () => {
  it('shows the trial end as the Europe/Berlin day, whatever the browser zone', () => {
    expect(formatGrowthOsDate('2026-12-21T19:15:00Z')).toBe('21 Dec 2026');
    expect(formatGrowthOsDate('2026-12-21T23:30:00Z')).toBe('22 Dec 2026');
    expect(formatGrowthOsDate(null)).toBe('');
  });
});
