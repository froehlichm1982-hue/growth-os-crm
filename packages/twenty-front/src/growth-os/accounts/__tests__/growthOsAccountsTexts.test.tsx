import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { render, screen } from '@testing-library/react';
import { type ReactNode } from 'react';
import { FormProvider, useForm } from 'react-hook-form';

import { GrowthOsBccInboxSection } from '~/growth-os/accounts/GrowthOsBccInboxSection';
import { GrowthOsMailSetupHelp } from '~/growth-os/accounts/GrowthOsMailSetupHelp';
import { GROWTH_OS_MAIL_PRESETS } from '~/growth-os/accounts/growthOsMailPresets';
import { messages as deMessages } from '~/locales/generated/de-DE';
import { messages as enMessages } from '~/locales/generated/en';

jest.mock('~/growth-os/accounts/GrowthOsSyncPlanNotice', () => ({
  GrowthOsSyncPlanNotice: () => null,
}));

jest.mock('@/ui/feedback/snack-bar-manager/hooks/useSnackBar', () => ({
  useSnackBar: () => ({
    enqueueErrorSnackBar: jest.fn(),
    enqueueSuccessSnackBar: jest.fn(),
  }),
}));

let mockIsConfigured = true;

jest.mock('@apollo/client/react', () => ({
  useQuery: () => ({
    loading: false,
    data: {
      growthOsBccInbox: {
        address: null,
        isAvailable: true,
        isConfigured: mockIsConfigured,
      },
    },
  }),
  useMutation: () => [jest.fn(), { loading: false }],
}));

const FormWrapper = ({ children }: { children: ReactNode }) => {
  const methods = useForm();

  return (
    // oxlint-disable-next-line react/jsx-props-no-spreading
    <FormProvider {...methods}>{children}</FormProvider>
  );
};

const renderInLocale = (locale: string, node: ReactNode) => {
  i18n.activate(locale);

  return render(
    <I18nProvider i18n={i18n}>
      <FormWrapper>{node}</FormWrapper>
    </I18nProvider>,
  );
};

// rc10: the BCC inbox and mail setup help were English in the German UI.
describe('Growth OS accounts texts', () => {
  beforeAll(() => {
    i18n.load({ en: enMessages, 'de-DE': deMessages });
  });

  afterAll(() => i18n.activate('en'));

  it('shows the BCC inbox in German', () => {
    renderInLocale('de-DE', <GrowthOsBccInboxSection />);

    expect(screen.getByText('BCC-Postfach')).toBeInTheDocument();
    expect(screen.getByText('BCC-Adresse erstellen')).toBeInTheDocument();
    expect(screen.queryByText('Create BCC address')).not.toBeInTheDocument();
  });

  it('shows the BCC inbox in English', () => {
    renderInLocale('en', <GrowthOsBccInboxSection />);

    expect(screen.getByText('BCC inbox')).toBeInTheDocument();
    expect(screen.getByText('Create BCC address')).toBeInTheDocument();
  });

  // rc12: the inbox stays off at launch; the notice promises nothing.
  describe('when the inbox is not enabled on the server', () => {
    beforeAll(() => {
      mockIsConfigured = false;
    });
    afterAll(() => {
      mockIsConfigured = true;
    });

    it.each([
      [
        'en',
        'The BCC inbox is not enabled for your workspace. For questions, contact support@scalepoint-ventures.com.',
      ],
      [
        'de-DE',
        'Das BCC-Postfach ist für deinen Workspace nicht aktiviert. Bei Fragen wende dich an support@scalepoint-ventures.com.',
      ],
    ])('%s: neutral notice without "yet"', (locale, notice) => {
      const { container } = renderInLocale(locale, <GrowthOsBccInboxSection />);

      expect(screen.getByText(notice)).toBeInTheDocument();
      expect(container.textContent).not.toMatch(
        /\byet\b|noch nicht|later|später|coming soon/i,
      );
    });
  });

  it('shows the mail setup help in German', () => {
    renderInLocale('de-DE', <GrowthOsMailSetupHelp />);

    expect(screen.getByText('Dein Mail-Anbieter')).toBeInTheDocument();
    expect(
      screen.getByText('Wie erstelle ich ein App-Passwort?'),
    ).toBeInTheDocument();
    expect(screen.getByText('Gut zu wissen')).toBeInTheDocument();
  });

  it('translates every provider note and promises nothing for later', () => {
    for (const preset of GROWTH_OS_MAIL_PRESETS) {
      i18n.activate('en');
      const english = i18n._(preset.note);
      i18n.activate('de-DE');
      const german = i18n._(preset.note);

      expect(german).not.toBe(english);
      expect(english).not.toMatch(/later|coming soon|until .* available/i);
    }
  });
});
