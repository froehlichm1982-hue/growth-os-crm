import { CombinedGraphQLErrors } from '@apollo/client/errors';

import {
  getGrowthOsErrorMessage,
  getGrowthOsGraphQLErrorText,
  isGrowthOsPlanLimitGraphQLError,
  isGrowthOsPlanLimitMessage,
} from '~/growth-os/plan/growthOsPlanLimitEvents';

const EN =
  'Starter includes 1 pipeline. Unlimited pipelines are included in Growth and Scale. Upgrade in Settings → Plan & Billing.';
const DE =
  'Starter umfasst 1 Pipeline. Unbegrenzt viele Pipelines gibt es in Growth und Scale. Upgraden kannst du unter Einstellungen → Tarif & Abrechnung.';

const planLimitError = (userFriendlyMessage: string) => ({
  message: EN,
  extensions: {
    code: 'FORBIDDEN',
    subCode: 'GROWTH_OS_PLAN_LIMIT',
    userFriendlyMessage,
  },
});

// rc7: server plan-limit messages arrive in the user's locale as userFriendlyMessage.
describe('Growth OS plan limit errors', () => {
  it('detects plan limits by subCode or by the EN/DE page name', () => {
    expect(isGrowthOsPlanLimitGraphQLError(planLimitError(DE))).toBe(true);
    expect(
      isGrowthOsPlanLimitGraphQLError({ message: EN, extensions: {} }),
    ).toBe(true);
    expect(isGrowthOsPlanLimitMessage(DE)).toBe(true);
    expect(isGrowthOsPlanLimitMessage('Something else')).toBe(false);
    expect(
      isGrowthOsPlanLimitGraphQLError({
        message: 'Record not found',
        extensions: { code: 'NOT_FOUND' },
      }),
    ).toBe(false);
  });

  it('shows the localized text (DE) and the English one for EN users', () => {
    expect(getGrowthOsGraphQLErrorText(planLimitError(DE))).toBe(DE);
    expect(getGrowthOsGraphQLErrorText(planLimitError(EN))).toBe(EN);
  });

  it('falls back to the message for upstream errors (generic userFriendlyMessage)', () => {
    expect(
      getGrowthOsGraphQLErrorText({
        message: 'Raw upstream message',
        extensions: { userFriendlyMessage: 'An error occurred.' },
      }),
    ).toBe('Raw upstream message');
  });

  it('getGrowthOsErrorMessage reads GraphQL errors, plain errors and unknowns', () => {
    const combined = new CombinedGraphQLErrors({
      errors: [
        {
          message:
            'Billing is unavailable right now. Please try again in a few minutes.',
          extensions: {
            subCode: 'GROWTH_OS_MESSAGE',
            userFriendlyMessage:
              'Die Abrechnung ist gerade nicht verfügbar. Bitte versuch es in ein paar Minuten noch einmal.',
          },
        },
      ],
    });

    expect(getGrowthOsErrorMessage(combined, 'fallback')).toBe(
      'Die Abrechnung ist gerade nicht verfügbar. Bitte versuch es in ein paar Minuten noch einmal.',
    );
    expect(getGrowthOsErrorMessage(new Error('boom'), 'fallback')).toBe('boom');
    expect(getGrowthOsErrorMessage('x', 'fallback')).toBe('fallback');
  });
});
