import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import { GrowthOsPlanStatus } from '~/growth-os/plan/GrowthOsPlanStatus';
import { messages as deMessages } from '~/locales/generated/de-DE';
import { messages as enMessages } from '~/locales/generated/en';

jest.mock('@apollo/client/react', () => ({
  useQuery: () => ({
    data: {
      growthOsPlan: {
        plan: 'growth',
        effectivePlan: 'growth',
        status: 'trialing',
        isTrial: true,
        trialDaysLeft: 14,
        trialEndsAt: '2026-12-21T19:15:00Z',
        isReadOnly: false,
        hasSubscription: false,
        seatsUsed: 1,
        seatsAllowed: 25,
      },
    },
    loading: false,
    refetch: jest.fn(),
  }),
}));

// rc3 browser recheck: the sidebar trial card kept the old language after a language switch until reload.
describe('GrowthOsPlanStatus follows a language switch without reload', () => {
  it('re-renders EN -> DE -> EN', () => {
    i18n.load({ en: enMessages, 'de-DE': deMessages });
    i18n.activate('en');
    render(
      <I18nProvider i18n={i18n}>
        <MemoryRouter>
          <GrowthOsPlanStatus />
        </MemoryRouter>
      </I18nProvider>,
    );

    expect(screen.getByText('Choose plan')).toBeTruthy();
    expect(screen.getByText(/Growth trial · 14 days left/)).toBeTruthy();

    act(() => i18n.activate('de-DE'));
    expect(screen.getByText('Tarif wählen')).toBeTruthy();
    expect(screen.getByText(/Growth-Testphase · noch 14 Tage/)).toBeTruthy();
    expect(screen.queryByText('Choose plan')).toBeNull();

    act(() => i18n.activate('en'));
    expect(screen.getByText('Choose plan')).toBeTruthy();
  });
});
