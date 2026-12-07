import {
  computeEffectiveEntitlement,
  growthOsTrialDaysLeft,
} from 'src/engine/core-modules/growth-os/utils/compute-effective-entitlement.util';

// QA rc2: a workspace created 7 Dec 2026 ~20:15 Europe/Berlin. Trial end = created + 14 days
// (CRM fallback and billing service alike) = 21 Dec 20:15 Berlin = 2026-12-21T19:15:00Z.
const END = new Date('2026-12-21T19:15:00Z');

describe('Growth OS trial days left (calendar days, Europe/Berlin)', () => {
  it.each([
    ['2026-12-07T19:15:00Z', 14], // signup, 20:15 Berlin
    ['2026-12-07T22:59:00Z', 14], // 23:59 Berlin, same day
    ['2026-12-07T23:30:00Z', 13], // 00:30 Berlin, 8 Dec
    ['2026-12-08T07:00:00Z', 13],
    ['2026-12-20T22:00:00Z', 1], // 23:00 Berlin on 20 Dec
    ['2026-12-21T08:00:00Z', 1], // last day
    ['2026-12-21T19:15:00Z', 0], // ended
  ])('%s -> %d', (now, days) => {
    expect(growthOsTrialDaysLeft(END, new Date(now))).toBe(days);
  });

  it('created + 14 days, shown as 21 Dec with 14 days left on the signup evening', () => {
    const created = new Date('2026-12-07T19:15:00Z');
    const e = computeEffectiveEntitlement({
      workspaceId: 'w',
      workspaceCreatedAt: created,
      stored: null,
      now: new Date('2026-12-07T19:20:00Z'),
      unpaidAccess: 'starter',
      aiMonthlyCap: null,
    } as never);

    expect(e.trialEndsAt?.toISOString()).toBe('2026-12-21T19:15:00.000Z');
    expect(e.trialDaysLeft).toBe(14);
    expect(
      e.trialEndsAt?.toLocaleDateString('en-GB', {
        timeZone: 'Europe/Berlin',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
    ).toBe('21 Dec 2026');
  });
});
