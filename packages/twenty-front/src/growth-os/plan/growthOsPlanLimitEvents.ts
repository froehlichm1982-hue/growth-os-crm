import { CombinedGraphQLErrors } from '@apollo/client/errors';

// Growth OS CRM: every server-side plan block (limits, read-only) carries a
// message that ends in "Settings → Plan & Billing". The Apollo error link
// emits it here so the app can always show it, even where the upstream UI
// swallows the error (optimistic writes, inline cell edits).
export const GROWTH_OS_PLAN_LIMIT_EVENT = 'growth-os-plan-limit';
export const GROWTH_OS_PLAN_LIMIT_DEDUPE_KEY = 'growth-os-plan-limit';

// Server subCodes (growth-os-plan.exception.ts): the error's
// extensions.userFriendlyMessage is then the text in the user's locale.
export const GROWTH_OS_PLAN_LIMIT_SUB_CODE = 'GROWTH_OS_PLAN_LIMIT';
export const GROWTH_OS_MESSAGE_SUB_CODE = 'GROWTH_OS_MESSAGE';

type GraphQLErrorLike = {
  message?: string;
  extensions?: Record<string, unknown> | null;
};

// The English server message (GraphQL error.message) names "Plan & Billing";
// the translated userFriendlyMessage names the page in the user's language.
export const isGrowthOsPlanLimitMessage = (
  message: unknown,
): message is string =>
  typeof message === 'string' &&
  (message.includes('Plan & Billing') ||
    message.includes('Tarif & Abrechnung'));

export const isGrowthOsPlanLimitGraphQLError = (error: GraphQLErrorLike) =>
  error.extensions?.subCode === GROWTH_OS_PLAN_LIMIT_SUB_CODE ||
  isGrowthOsPlanLimitMessage(error.message);

// Text to show for a Growth OS server error: the localized userFriendlyMessage
// when the server marked it as a Growth OS message, else the raw message.
export const getGrowthOsGraphQLErrorText = (error: GraphQLErrorLike) => {
  const subCode = error.extensions?.subCode;
  const userFriendlyMessage = error.extensions?.userFriendlyMessage;

  if (
    (subCode === GROWTH_OS_PLAN_LIMIT_SUB_CODE ||
      subCode === GROWTH_OS_MESSAGE_SUB_CODE) &&
    typeof userFriendlyMessage === 'string' &&
    userFriendlyMessage.length > 0
  ) {
    return userFriendlyMessage;
  }

  return error.message ?? '';
};

// For catch blocks around Growth OS mutations (plan page, BCC inbox, sample data).
export const getGrowthOsErrorMessage = (error: unknown, fallback: string) => {
  if (CombinedGraphQLErrors.is(error)) {
    const first = error.errors[0];

    return (first ? getGrowthOsGraphQLErrorText(first) : '') || fallback;
  }

  return error instanceof Error && error.message ? error.message : fallback;
};

export const emitGrowthOsPlanLimit = (message: string) => {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<string>(GROWTH_OS_PLAN_LIMIT_EVENT, { detail: message }),
  );
};
