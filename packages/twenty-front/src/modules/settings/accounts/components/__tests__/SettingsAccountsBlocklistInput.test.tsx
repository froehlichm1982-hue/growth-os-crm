import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { render, screen } from '@testing-library/react';

import { SettingsAccountsBlocklistInput } from '@/settings/accounts/components/SettingsAccountsBlocklistInput';
import { messages as deMessages } from '~/locales/generated/de-DE';
import { messages as enMessages } from '~/locales/generated/en';

const renderInLocale = (locale: string) => {
  i18n.activate(locale);

  return render(
    <I18nProvider i18n={i18n}>
      <SettingsAccountsBlocklistInput
        updateBlockedEmailList={jest.fn()}
        blockedEmailOrDomainList={[]}
      />
    </I18nProvider>,
  );
};

// rc10 browser check: upstream sample "eddy@gmail.com, @apple.com".
describe('SettingsAccountsBlocklistInput placeholder', () => {
  beforeAll(() => {
    i18n.load({ en: enMessages, 'de-DE': deMessages });
  });

  afterAll(() => i18n.activate('en'));

  it('shows a neutral English example', () => {
    renderInLocale('en');
    expect(
      screen.getByPlaceholderText('name@example.com, @company.com'),
    ).toBeInTheDocument();
  });

  it('shows a German example in the German UI', () => {
    renderInLocale('de-DE');
    expect(
      screen.getByPlaceholderText('name@beispiel.de, @firma.de'),
    ).toBeInTheDocument();
    expect(
      screen.queryByPlaceholderText(/eddy@gmail\.com/),
    ).not.toBeInTheDocument();
  });
});
