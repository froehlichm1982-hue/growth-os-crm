import { i18n } from '@lingui/core';
import { t } from '@lingui/core/macro';

import { type GrowthOsPlanData } from '~/growth-os/plan/growthOsPlanGraphql';
import {
  formatGrowthOsInvoiceDate,
  getGrowthOsNextInvoiceAt,
} from '~/growth-os/plan/useGrowthOsPlan';
import { messages as deMessages } from '~/locales/generated/de-DE';
import { messages as enMessages } from '~/locales/generated/en';

// rc6: "Next invoice on 19 Jan 2027" / "Nächste Rechnung am 19.01.2027" for running paid plans.
const plan = (o: Partial<GrowthOsPlanData>) =>
  ({
    plan: 'growth',
    effectivePlan: 'growth',
    status: 'active',
    isTrial: false,
    trialEndsAt: null,
    trialDaysLeft: null,
    graceEndsAt: null,
    isReadOnly: false,
    cancelAtPeriodEnd: false,
    hasSubscription: true,
    interval: 'month',
    currentPeriodEnd: '2027-01-19T22:06:56Z',
    ...o,
  }) as GrowthOsPlanData;

describe('formatGrowthOsInvoiceDate', () => {
  afterEach(() => i18n.activate('en'));

  it('EN: 19 Jan 2027; DE: 19.01.2027 (Berlin calendar day)', () => {
    i18n.load({ en: enMessages, 'de-DE': deMessages });
    i18n.activate('en');
    expect(formatGrowthOsInvoiceDate('2027-01-19T22:06:56Z')).toBe(
      '19 Jan 2027',
    );
    expect(formatGrowthOsInvoiceDate('2027-01-19T23:30:00Z')).toBe(
      '20 Jan 2027',
    );
    i18n.activate('de-DE');
    expect(formatGrowthOsInvoiceDate('2027-01-19T22:06:56Z')).toBe(
      '19.01.2027',
    );
    expect(formatGrowthOsInvoiceDate('2027-01-19T23:30:00Z')).toBe(
      '20.01.2027',
    );
    expect(formatGrowthOsInvoiceDate(null)).toBe('');
  });

  it('DE catalog: "Next invoice on {nextInvoiceDate}" -> "Nächste Rechnung am {nextInvoiceDate}"', () => {
    i18n.load({ en: enMessages, 'de-DE': deMessages });
    i18n.activate('de-DE');
    const nextInvoiceDate = '19.01.2027';

    // Same message (same generated id) as the plan page.
    expect(t`Next invoice on ${nextInvoiceDate}`).toBe(
      'Nächste Rechnung am 19.01.2027',
    );
  });
});

describe('getGrowthOsNextInvoiceAt', () => {
  it.each([
    ['active paid plan', {}, '2027-01-19T22:06:56Z'],
    ['no date from the service', { currentPeriodEnd: null }, null],
    [
      'card-free trial',
      { status: 'trialing', isTrial: true, hasSubscription: false },
      null,
    ],
    [
      'plan bought during the trial (billing starts at trial end)',
      { status: 'trialing', isTrial: true },
      null,
    ],
    ['cancelled at period end', { cancelAtPeriodEnd: true }, null],
    ['past_due', { status: 'past_due' }, null],
    ['read-only', { isReadOnly: true }, null],
    ['canceled', { status: 'canceled', hasSubscription: false }, null],
  ] as [string, Partial<GrowthOsPlanData>, string | null][])(
    '%s',
    (_n, o, expected) => {
      expect(getGrowthOsNextInvoiceAt(plan(o))).toBe(expected);
    },
  );
});
