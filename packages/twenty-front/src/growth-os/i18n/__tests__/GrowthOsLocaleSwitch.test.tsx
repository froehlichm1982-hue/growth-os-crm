import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { act, fireEvent, render, screen } from '@testing-library/react';

import { GrowthOsLocaleSwitch } from '~/growth-os/i18n/GrowthOsLocaleSwitch';

const mockDynamicActivate = jest.fn(async (locale: string) => {
  i18n.load(locale, {});
  i18n.activate(locale);
});

jest.mock('~/utils/i18n/dynamicActivate', () => ({
  dynamicActivate: (locale: string) => mockDynamicActivate(locale),
}));

describe('GrowthOsLocaleSwitch', () => {
  beforeEach(() => {
    localStorage.clear();
    mockDynamicActivate.mockClear();
    i18n.load('de-DE', {});
    i18n.activate('de-DE');
  });

  it('marks the active language and stores a manual choice', async () => {
    render(
      <I18nProvider i18n={i18n}>
        <GrowthOsLocaleSwitch />
      </I18nProvider>,
    );

    expect(screen.getByRole('button', { name: 'Deutsch' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'English' }));
    });

    expect(localStorage.getItem('locale')).toBe('en');
    expect(mockDynamicActivate).toHaveBeenCalledWith('en');
    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
});
