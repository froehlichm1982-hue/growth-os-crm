import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import { GrowthOsPlanStatus } from '~/growth-os/plan/GrowthOsPlanStatus';
import {
  getGrowthOsMeterCount,
  getGrowthOsPipelineMeterLabel,
  getGrowthOsUserMeterLabel,
} from '~/growth-os/plan/growthOsPlanMeterLabels';
import { messages as deMessages } from '~/locales/generated/de-DE';
import { messages as enMessages } from '~/locales/generated/en';

let mockSeats: { seatsUsed: number; seatsAllowed: number | null } = {
  seatsUsed: 1,
  seatsAllowed: 3,
};

jest.mock('@apollo/client/react', () => ({
  useQuery: () => ({
    data: {
      growthOsPlan: {
        plan: 'starter',
        effectivePlan: 'starter',
        status: 'active',
        isTrial: false,
        trialDaysLeft: null,
        trialEndsAt: null,
        isReadOnly: false,
        hasSubscription: false,
        ...mockSeats,
      },
    },
    loading: false,
    refetch: jest.fn(),
  }),
}));

i18n.load({ en: enMessages, 'de-DE': deMessages });

const renderStatus = () =>
  render(
    <I18nProvider i18n={i18n}>
      <MemoryRouter>
        <GrowthOsPlanStatus />
      </MemoryRouter>
    </I18nProvider>,
  );

// rc6: live rc4 showed "1 Pipelines" (EN and DE) on the Starter plan page.
describe('Growth OS plan count labels', () => {
  afterEach(() => i18n.activate('en'));

  it('uses the limit, or the count without a limit, for the meter label', () => {
    expect(getGrowthOsMeterCount(1, 1)).toBe(1);
    expect(getGrowthOsMeterCount(1, 3)).toBe(3);
    expect(getGrowthOsMeterCount(2, null)).toBe(2);
    expect(getGrowthOsMeterCount(1, null)).toBe(1);
  });

  it('pluralises the plan page meters in EN', () => {
    i18n.activate('en');
    expect(getGrowthOsPipelineMeterLabel(1)).toBe('Pipeline');
    expect(getGrowthOsPipelineMeterLabel(3)).toBe('Pipelines');
    expect(getGrowthOsUserMeterLabel(1)).toBe('User');
    expect(getGrowthOsUserMeterLabel(3)).toBe('Users');
  });

  it('pluralises the plan page meters in DE', () => {
    i18n.activate('de-DE');
    expect(getGrowthOsPipelineMeterLabel(1)).toBe('Pipeline');
    expect(getGrowthOsPipelineMeterLabel(3)).toBe('Pipelines');
    expect(getGrowthOsUserMeterLabel(1)).toBe('Benutzer');
    expect(getGrowthOsUserMeterLabel(3)).toBe('Benutzer');
  });

  it.each([
    [1, 1, 'en', '1 of 1 seat in use'],
    [1, 3, 'en', '1 of 3 seats in use'],
    [1, null, 'en', '1 seat in use'],
    [2, null, 'en', '2 seats in use'],
    [1, 1, 'de-DE', '1 von 1 Platz belegt'],
    [1, 3, 'de-DE', '1 von 3 Plätzen belegt'],
    [1, null, 'de-DE', '1 Platz belegt'],
    [2, null, 'de-DE', '2 Plätze belegt'],
  ])(
    'sidebar seat line for %i used of %p (%s)',
    (seatsUsed, seatsAllowed, locale, expected) => {
      mockSeats = { seatsUsed, seatsAllowed };
      i18n.activate(locale);
      renderStatus();
      expect(screen.getByText(expected)).toBeTruthy();
    },
  );
});
