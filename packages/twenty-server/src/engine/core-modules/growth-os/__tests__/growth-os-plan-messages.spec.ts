import { type I18n, setupI18n } from '@lingui/core';
import { compileMessage } from '@lingui/message-utils/compileMessage';

import { generateGraphQLErrorFromError } from 'src/engine/core-modules/graphql/utils/generate-graphql-error-from-error.util';
import { GROWTH_OS_FEATURE_MIN_PLAN } from 'src/engine/core-modules/growth-os/growth-os-plan.constants';
import {
  GROWTH_OS_PLAN_LIMIT_SUB_CODE,
  GrowthOsPlanLimitException,
} from 'src/engine/core-modules/growth-os/growth-os-plan.exception';
import {
  growthOsAiCapMessage,
  growthOsBccInboxNotConfiguredMessage,
  growthOsBillingUnavailableMessage,
  growthOsCustomFieldLimitMessage,
  growthOsFeatureNotInPlanMessage,
  growthOsFeatureUnavailableMessage,
  growthOsIntervalConflictMessage,
  growthOsPipelineLimitMessage,
  growthOsReadOnlyNoPlanMessage,
  growthOsReadOnlyPaymentFailedMessage,
  growthOsSeatLimitMessage,
} from 'src/engine/core-modules/growth-os/growth-os-plan.messages';
import { messages as deMessages } from 'src/engine/core-modules/i18n/locales/generated/de-DE';
import { messages as enMessages } from 'src/engine/core-modules/i18n/locales/generated/en';
import { workspaceQueryRunnerGraphqlApiExceptionHandler } from 'src/engine/api/graphql/workspace-query-runner/utils/workspace-query-runner-graphql-api-exception-handler.util';
import { convertExceptionToGraphQLError } from 'src/engine/utils/global-exception-handler.util';

const makeI18n = (locale: string, messages: typeof enMessages): I18n => {
  const instance = setupI18n({ locale, messages: { [locale]: messages } });

  instance.setMessagesCompiler(compileMessage);

  return instance;
};

const en = makeI18n('en', enMessages);
const de = makeI18n('de-DE', deMessages);

// rc7: plan limit / read-only messages are rendered in the user's locale.
describe('Growth OS server messages EN/DE', () => {
  it.each([
    [
      1,
      1,
      'Your Starter plan includes 1 seat and 1 is already taken',
      'Dein Tarif Starter umfasst 1 Platz, und 1 ist bereits belegt',
    ],
    [
      3,
      3,
      'Your Starter plan includes 3 seats and 3 are already taken',
      'Dein Tarif Starter umfasst 3 Plätze, und 3 sind bereits belegt',
    ],
  ])(
    'seat limit for %i seats, %i taken',
    (seatsAllowed, taken, enText, deText) => {
      const message = growthOsSeatLimitMessage({
        planLabel: 'Starter',
        seatsAllowed,
        taken,
      });

      expect(en._(message)).toContain(enText);
      expect(en._(message)).toContain('Settings → Plan & Billing');
      expect(de._(message)).toContain(deText);
      expect(de._(message)).toContain('Einstellungen → Tarif & Abrechnung');
    },
  );

  it('pipeline limit agrees with its number', () => {
    expect(
      en._(
        growthOsPipelineLimitMessage({ planLabel: 'Starter', maxPipelines: 1 }),
      ),
    ).toBe(
      'Starter includes 1 pipeline. Unlimited pipelines are included in Growth and Scale. Upgrade in Settings → Plan & Billing.',
    );
    expect(
      en._(
        growthOsPipelineLimitMessage({ planLabel: 'Starter', maxPipelines: 2 }),
      ),
    ).toContain('includes 2 pipelines.');
    expect(
      de._(
        growthOsPipelineLimitMessage({ planLabel: 'Starter', maxPipelines: 1 }),
      ),
    ).toBe(
      'Starter umfasst 1 Pipeline. Unbegrenzt viele Pipelines gibt es in Growth und Scale. Upgraden kannst du unter Einstellungen → Tarif & Abrechnung.',
    );
  });

  it('custom field limit EN/DE, singular and plural', () => {
    expect(
      en._(
        growthOsCustomFieldLimitMessage({
          planLabel: 'Starter',
          maxCustomFields: 10,
        }),
      ),
    ).toContain('Starter includes 10 custom fields per object.');
    expect(
      en._(
        growthOsCustomFieldLimitMessage({
          planLabel: 'Starter',
          maxCustomFields: 1,
        }),
      ),
    ).toContain('includes 1 custom field per object.');
    expect(
      de._(
        growthOsCustomFieldLimitMessage({
          planLabel: 'Starter',
          maxCustomFields: 10,
        }),
      ),
    ).toContain('Starter umfasst 10 eigene Felder pro Objekt.');
    expect(
      de._(
        growthOsCustomFieldLimitMessage({
          planLabel: 'Starter',
          maxCustomFields: 1,
        }),
      ),
    ).toContain('umfasst 1 eigenes Feld pro Objekt.');
  });

  it('read-only messages EN/DE', () => {
    expect(en._(growthOsReadOnlyNoPlanMessage())).toMatch(
      /^This workspace is read-only because it has no active plan\./,
    );
    expect(de._(growthOsReadOnlyNoPlanMessage())).toMatch(
      /^Dieser Arbeitsbereich ist schreibgeschützt, weil er keinen aktiven Tarif hat\./,
    );
    expect(en._(growthOsReadOnlyPaymentFailedMessage())).toMatch(
      /last payment failed/,
    );
    expect(de._(growthOsReadOnlyPaymentFailedMessage())).toMatch(
      /letzte Zahlung fehlgeschlagen ist.*Tarif & Abrechnung/,
    );
  });

  it('feature prompts name the minimum plan of GROWTH_OS_FEATURE_MIN_PLAN', () => {
    for (const [feature, minPlan] of Object.entries(
      GROWTH_OS_FEATURE_MIN_PLAN,
    )) {
      const message = growthOsFeatureNotInPlanMessage(
        feature as keyof typeof GROWTH_OS_FEATURE_MIN_PLAN,
        'Starter',
      );
      const enText = en._(message);
      const deText = de._(message);

      expect(enText).toContain(
        minPlan === 'growth'
          ? 'included in Growth and Scale.'
          : 'included in Scale.',
      );
      expect(enText).toContain('Your workspace is on Starter.');
      expect(deText).toContain(
        minPlan === 'growth'
          ? 'in Growth und Scale enthalten.'
          : 'in Scale enthalten.',
      );
      expect(deText).toContain('Dein Arbeitsbereich nutzt Starter.');
    }
    expect(
      de._(growthOsFeatureNotInPlanMessage('workflows', 'Starter')),
    ).toMatch(/^Workflows sind in Growth und Scale enthalten/);
  });

  it('other messages have a German text', () => {
    for (const message of [
      growthOsFeatureUnavailableMessage(),
      growthOsAiCapMessage(100),
      growthOsBccInboxNotConfiguredMessage(),
      growthOsBillingUnavailableMessage(),
      growthOsIntervalConflictMessage(),
    ]) {
      expect(de._(message)).not.toBe(en._(message));
    }
    expect(de._(growthOsAiCapMessage(1))).toContain('seine 1 KI-Anfrage');
    expect(en._(growthOsAiCapMessage(1))).toContain('its 1 AI request for');
  });
});

describe('GrowthOsPlanLimitException over GraphQL', () => {
  const exception = new GrowthOsPlanLimitException(
    growthOsPipelineLimitMessage({ planLabel: 'Starter', maxPipelines: 1 }),
    'pipelines',
  );

  it('keeps the English message for REST and API clients', () => {
    expect(exception.getStatus()).toBe(403);
    expect(exception.message).toBe(
      'Starter includes 1 pipeline. Unlimited pipelines are included in Growth and Scale. Upgrade in Settings → Plan & Billing.',
    );
    expect(exception.getResponse()).toMatchObject({
      error: 'GROWTH_OS_PLAN_LIMIT',
      limit: 'pipelines',
    });
  });

  it('carries the descriptor and subCode into the GraphQL error', () => {
    const graphqlError = convertExceptionToGraphQLError(exception);

    expect(graphqlError.extensions.code).toBe('FORBIDDEN');
    expect(graphqlError.extensions.subCode).toBe(GROWTH_OS_PLAN_LIMIT_SUB_CODE);
    expect(de._(graphqlError.extensions.userFriendlyMessage)).toContain(
      'Starter umfasst 1 Pipeline.',
    );
  });

  it('renders userFriendlyMessage in the request locale', () => {
    const deError = generateGraphQLErrorFromError(exception, de);
    const enError = generateGraphQLErrorFromError(exception, en);

    expect(deError.message).toContain('Starter includes 1 pipeline.');
    expect(deError.extensions.userFriendlyMessage).toBe(
      'Starter umfasst 1 Pipeline. Unbegrenzt viele Pipelines gibt es in Growth und Scale. Upgraden kannst du unter Einstellungen → Tarif & Abrechnung.',
    );
    expect(enError.extensions.userFriendlyMessage).toBe(exception.message);
  });
});

describe('GrowthOsPlanLimitException on the workspace /graphql (record) path', () => {
  it('becomes FORBIDDEN with the translatable message instead of an internal error', () => {
    const exception = new GrowthOsPlanLimitException(
      growthOsReadOnlyNoPlanMessage(),
      'readOnly',
    );
    let thrown: unknown;

    try {
      workspaceQueryRunnerGraphqlApiExceptionHandler(exception);
    } catch (error) {
      thrown = error;
    }

    const graphqlError = thrown as ReturnType<
      typeof convertExceptionToGraphQLError
    >;

    expect(graphqlError.extensions.code).toBe('FORBIDDEN');
    expect(graphqlError.extensions.subCode).toBe(GROWTH_OS_PLAN_LIMIT_SUB_CODE);
    expect(graphqlError.message).toMatch(/^This workspace is read-only/);
    expect(de._(graphqlError.extensions.userFriendlyMessage)).toMatch(
      /^Dieser Arbeitsbereich ist schreibgeschützt/,
    );
  });
});
