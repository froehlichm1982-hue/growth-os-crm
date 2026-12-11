import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { render } from '@testing-library/react';

import { SettingsAccounts } from '~/pages/settings/accounts/SettingsAccounts';
import { messages as deMessages } from '~/locales/generated/de-DE';
import { messages as enMessages } from '~/locales/generated/en';

const layoutProps: { title?: unknown; links?: { children: unknown }[] }[] = [];

jest.mock('@/settings/components/layout/SettingsPageLayout', () => ({
  SettingsPageLayout: (props: {
    title: unknown;
    links: { children: unknown }[];
  }) => {
    layoutProps.push(props);
    return null;
  },
}));

jest.mock('@/settings/accounts/hooks/useMyConnectedAccounts', () => ({
  useMyConnectedAccounts: () => ({ accounts: [], loading: true }),
}));

// rc8 browser check: tab "Konten - Einstellungen" but breadcrumb "Konto".
describe('SettingsAccounts heading and breadcrumb', () => {
  beforeAll(() => {
    i18n.load({ en: enMessages, 'de-DE': deMessages });
  });

  afterAll(() => i18n.activate('en'));

  it.each([
    ['en', 'Accounts'],
    ['de-DE', 'Konten'],
  ])('%s: title and last crumb match the nav label', (locale, label) => {
    layoutProps.length = 0;
    i18n.activate(locale);

    render(
      <I18nProvider i18n={i18n}>
        <SettingsAccounts />
      </I18nProvider>,
    );

    const props = layoutProps[layoutProps.length - 1];

    expect(props.title).toBe(label);
    expect(props.links?.[props.links.length - 1].children).toBe(label);
  });
});
