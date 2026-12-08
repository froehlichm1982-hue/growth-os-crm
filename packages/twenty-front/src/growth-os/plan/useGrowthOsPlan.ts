import { useQuery } from '@apollo/client/react';
import { i18n } from '@lingui/core';
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';

import {
  GROWTH_OS_PLAN_QUERY,
  type GrowthOsPlanData,
} from '~/growth-os/plan/growthOsPlanGraphql';

export const useGrowthOsPlan = ({ skip = false }: { skip?: boolean } = {}) => {
  // Subscribe to the active locale: the plan widgets (sidebar card, banner, plan page) build their text with the
  // global `t`, so without this they kept the old language after a language switch until reload.
  useLingui();
  const { data, loading, refetch } = useQuery<{
    growthOsPlan: GrowthOsPlanData;
  }>(GROWTH_OS_PLAN_QUERY, {
    skip,
    fetchPolicy: 'cache-and-network',
  });

  return { plan: data?.growthOsPlan, loading, refetch };
};

export const GROWTH_OS_PLAN_LABELS = {
  starter: 'Starter',
  growth: 'Growth',
  scale: 'Scale',
} as const;

// Billing dates are shown in Europe/Berlin (like the billing service mails and the server's
// trialDaysLeft), so a browser in another zone never shows a different day than the count.
export const GROWTH_OS_DISPLAY_TIME_ZONE = 'Europe/Berlin';

export const formatGrowthOsDate = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString(
        i18n.locale?.startsWith('de') ? 'de-DE' : 'en-GB',
        {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          timeZone: GROWTH_OS_DISPLAY_TIME_ZONE,
        },
      )
    : '';

// Next invoice date: EN "19 Jan 2027", DE "19.01.2027", always the Europe/Berlin calendar day.
export const formatGrowthOsInvoiceDate = (iso: string | null) =>
  iso
    ? i18n.locale?.startsWith('de')
      ? new Date(iso).toLocaleDateString('de-DE', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          timeZone: GROWTH_OS_DISPLAY_TIME_ZONE,
        })
      : new Date(iso).toLocaleDateString('en-GB', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          timeZone: GROWTH_OS_DISPLAY_TIME_ZONE,
        })
    : '';

// The next billing date (currentPeriodEnd from the billing service) for a running paid plan. Hidden
// during any trial (also a plan bought during the trial), when the plan is cancelled at the period end
// (the page says "full access until" instead), when read-only, and when the service sent none.
// Display only.
export const getGrowthOsNextInvoiceAt = (plan: GrowthOsPlanData) =>
  plan.status === 'active' &&
  !plan.isTrial &&
  plan.hasSubscription &&
  !plan.cancelAtPeriodEnd &&
  !plan.isReadOnly &&
  plan.currentPeriodEnd
    ? plan.currentPeriodEnd
    : null;

export const getGrowthOsStatusLine = (plan: GrowthOsPlanData) => {
  const label = GROWTH_OS_PLAN_LABELS[plan.plan];

  switch (plan.status) {
    case 'trialing':
      if (plan.hasSubscription) {
        return t`${label} plan · billing starts ${formatGrowthOsDate(plan.trialEndsAt)}`;
      }

      return plan.trialDaysLeft === 1
        ? t`${label} trial · 1 day left`
        : t`${label} trial · ${plan.trialDaysLeft ?? 0} days left`;
    case 'trial_expired':
      return plan.isReadOnly
        ? t`Trial ended · read-only`
        : t`Trial ended · Starter limits until ${formatGrowthOsDate(plan.graceEndsAt)}`;
    case 'active':
      return t`${label} plan`;
    case 'past_due':
      return plan.isReadOnly
        ? t`Payment failed · read-only`
        : t`Payment failed · fix by ${formatGrowthOsDate(plan.graceEndsAt)}`;
    default:
      return plan.isReadOnly
        ? t`No active plan · read-only`
        : t`Plan ended · Starter limits until ${formatGrowthOsDate(plan.graceEndsAt)}`;
  }
};
