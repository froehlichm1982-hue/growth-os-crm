import { type MessageDescriptor } from '@lingui/core';
import { msg, plural } from '@lingui/core/macro';

import { type GrowthOsFeature } from 'src/engine/core-modules/growth-os/growth-os-plan.constants';

// Customer-visible Growth OS server messages (plan limits, seats, read-only).
// Each is a lingui descriptor: the GraphQL error handler renders it in the
// user's locale (userWorkspace.locale, else x-locale); German texts live in
// scripts/growth-os-de-fixes.py. Plan names (Starter, Growth, Scale) are
// product names and stay untranslated.

export const growthOsReadOnlyPaymentFailedMessage = (): MessageDescriptor =>
  msg`This workspace is read-only because the last payment failed. Update your payment method in Settings → Plan & Billing to keep editing. You can still view and export your data.`;

export const growthOsReadOnlyNoPlanMessage = (): MessageDescriptor =>
  msg`This workspace is read-only because it has no active plan. Choose a plan in Settings → Plan & Billing to keep editing. You can still view and export your data.`;

export const growthOsFeatureUnavailableMessage = (): MessageDescriptor =>
  msg`This feature is not available.`;

// Upgrade prompt per feature; the minimum plan is GROWTH_OS_FEATURE_MIN_PLAN
// (growth for all but ai, which is scale; a spec keeps both in sync).
export const growthOsFeatureNotInPlanMessage = (
  feature: GrowthOsFeature,
  currentPlan: string,
): MessageDescriptor => {
  switch (feature) {
    case 'emailCalendarSync':
      return msg`Email & calendar sync is included in Growth and Scale. Your workspace is on ${currentPlan}. Upgrade in Settings → Plan & Billing.`;
    case 'workflows':
      return msg`Workflows are included in Growth and Scale. Your workspace is on ${currentPlan}. Upgrade in Settings → Plan & Billing.`;
    case 'customObjects':
      return msg`Custom objects are included in Growth and Scale. Your workspace is on ${currentPlan}. Upgrade in Settings → Plan & Billing.`;
    case 'customRoles':
      return msg`Custom roles are included in Growth and Scale. Your workspace is on ${currentPlan}. Upgrade in Settings → Plan & Billing.`;
    case 'api':
      return msg`API & webhooks is included in Growth and Scale. Your workspace is on ${currentPlan}. Upgrade in Settings → Plan & Billing.`;
    case 'ai':
      return msg`AI features are included in Scale. Your workspace is on ${currentPlan}. Upgrade in Settings → Plan & Billing.`;
  }
};

export const growthOsSeatLimitMessage = ({
  planLabel,
  seatsAllowed,
  taken,
}: {
  planLabel: string;
  seatsAllowed: number;
  taken: number;
}): MessageDescriptor =>
  msg`Your ${planLabel} plan includes ${plural(seatsAllowed, { one: '# seat', other: '# seats' })} and ${plural(taken, { one: '# is', other: '# are' })} already taken (members and pending invitations). Add seats or upgrade in Settings → Plan & Billing.`;

export const growthOsPipelineLimitMessage = ({
  planLabel,
  maxPipelines,
}: {
  planLabel: string;
  maxPipelines: number;
}): MessageDescriptor =>
  msg`${planLabel} includes ${plural(maxPipelines, { one: '# pipeline', other: '# pipelines' })}. Unlimited pipelines are included in Growth and Scale. Upgrade in Settings → Plan & Billing.`;

export const growthOsCustomFieldLimitMessage = ({
  planLabel,
  maxCustomFields,
}: {
  planLabel: string;
  maxCustomFields: number;
}): MessageDescriptor =>
  msg`${planLabel} includes ${plural(maxCustomFields, { one: '# custom field', other: '# custom fields' })} per object. Unlimited custom fields are included in Growth and Scale. Upgrade in Settings → Plan & Billing.`;

export const growthOsAiCapMessage = (aiMonthlyCap: number): MessageDescriptor =>
  msg`This workspace has used its ${plural(aiMonthlyCap, { one: '# AI request', other: '# AI requests' })} for this month. The allowance resets on the 1st. Contact support to raise it.`;

export const growthOsBccInboxNotConfiguredMessage = (): MessageDescriptor =>
  msg`The BCC inbox is not set up on this server yet. Please contact support@scalepoint-ventures.com.`;

export const growthOsBillingUnavailableMessage = (): MessageDescriptor =>
  msg`Billing is unavailable right now. Please try again in a few minutes.`;

// Same text as INTERVAL_CONFLICT_MESSAGE_EN/_DE (growth-os-billing.service.ts).
export const growthOsIntervalConflictMessage = (): MessageDescriptor =>
  msg`The billing interval can’t be changed here because your plan is combined with another Growth OS product. Please contact support@scalepoint-ventures.com and we will switch it for you.`;
