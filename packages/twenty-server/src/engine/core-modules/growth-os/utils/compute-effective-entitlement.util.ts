import {
  GROWTH_OS_GRACE_DAYS,
  GROWTH_OS_PLAN_DEFINITIONS,
  GROWTH_OS_TRIAL_DAYS,
  GROWTH_OS_TRIAL_PLAN,
  type GrowthOsBillingInterval,
  type GrowthOsBillingStatus,
  type GrowthOsEffectiveStatus,
  type GrowthOsFeature,
  type GrowthOsPlan,
} from 'src/engine/core-modules/growth-os/growth-os-plan.constants';
import { growthOsDisplayNow } from 'src/engine/core-modules/growth-os/utils/growth-os-service-time.util';

const DAY_MS = 24 * 60 * 60 * 1000;

// Growth OS shows billing dates in Europe/Berlin, like the billing service mails. The days left
// count calendar days in that zone, so "until 21 Dec" and "14 days left" always agree (a trial
// started 7 Dec 20:15 ends 21 Dec 20:15: 14 days on 7 Dec, 13 on 8 Dec, 1 on its last day).
export const GROWTH_OS_DISPLAY_TIME_ZONE = 'Europe/Berlin';

const berlinDayNumber = (date: Date) => {
  const [year, month, day] = new Intl.DateTimeFormat('en-CA', {
    timeZone: GROWTH_OS_DISPLAY_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .format(date)
    .split('-')
    .map(Number);

  return Math.round(Date.UTC(year, month - 1, day) / DAY_MS);
};

export const growthOsTrialDaysLeft = (trialEndsAt: Date, now: Date) =>
  now.getTime() >= trialEndsAt.getTime()
    ? 0
    : Math.max(1, berlinDayNumber(trialEndsAt) - berlinDayNumber(now));

// Row as stored in core."growthOsPlanEntitlement" (null = never billed).
export type GrowthOsStoredEntitlement = {
  workspaceId: string;
  plan: GrowthOsPlan;
  status: GrowthOsBillingStatus;
  seats: number | null;
  interval: GrowthOsBillingInterval | null;
  trialEndsAt: Date | null;
  currentPeriodEnd: Date | null;
  statusChangedAt: Date | null;
  featureOverrides: Partial<Record<GrowthOsFeature, boolean>> | null;
  aiMonthlyCap: number | null;
  aiUsageCount: number;
  aiUsagePeriod: string | null;
  // From growth-os-billing (null = not sent: the CRM's own grace clock decides).
  readOnly?: boolean | null;
  graceUntil?: Date | null;
  lookupKey?: string | null;
  cancelAtPeriodEnd?: boolean | null;
  // growth-os-billing version (null/undefined = local or older mock state).
  version?: number | null;
  // When the service last confirmed this row: last applied push / last reconcile read.
  updatedAt?: Date | null;
  syncedAt?: Date | null;
  // Billing service clock of the last applied push (display only). Null/undefined = not sent.
  serviceTime?: Date | null;
};

export type GrowthOsEffectiveEntitlement = {
  workspaceId: string;
  // plan the customer subscribed to (or trial plan)
  plan: GrowthOsPlan;
  // plan whose limits apply right now
  effectivePlan: GrowthOsPlan;
  status: GrowthOsEffectiveStatus;
  isTrial: boolean;
  trialEndsAt: Date | null;
  trialDaysLeft: number | null;
  // The service clock the display counts from, when it is not the wall clock (Stripe test clock); else null.
  serviceTime: Date | null;
  graceEndsAt: Date | null;
  isReadOnly: boolean;
  cancelAtPeriodEnd: boolean;
  hasSubscription: boolean;
  interval: GrowthOsBillingInterval | null;
  currentPeriodEnd: Date | null;
  seatsPurchased: number | null;
  seatsAllowed: number | null;
  maxPipelines: number | null;
  maxCustomFieldsPerObject: number | null;
  apiRequestsPerMinute: number;
  aiMonthlyCap: number;
  features: Record<GrowthOsFeature, boolean>;
};

const addDays = (date: Date, days: number) =>
  new Date(date.getTime() + days * DAY_MS);

const isDefinedDate = (value: Date | string | null | undefined) =>
  value !== null &&
  value !== undefined &&
  !Number.isNaN(new Date(value).getTime());

const isDefinedNumber = (value: number | null | undefined): value is number =>
  typeof value === 'number';

const latestDate = (...values: (Date | string | null | undefined)[]) => {
  const times = values
    .filter(isDefinedDate)
    .map((value) => new Date(value as Date | string).getTime());

  return times.length > 0 ? new Date(Math.max(...times)) : null;
};

export const computeEffectiveEntitlement = ({
  workspaceId,
  stored,
  workspaceCreatedAt,
  now,
  unpaidAccess,
  aiMonthlyCap,
}: {
  workspaceId: string;
  stored: GrowthOsStoredEntitlement | null;
  workspaceCreatedAt: Date;
  now: Date;
  unpaidAccess: 'read_only' | 'starter';
  aiMonthlyCap: number;
}): GrowthOsEffectiveEntitlement => {
  let plan: GrowthOsPlan = stored?.plan ?? GROWTH_OS_TRIAL_PLAN;
  let effectivePlan: GrowthOsPlan;
  let status: GrowthOsEffectiveStatus;
  let trialEndsAt: Date | null = null;
  let graceEndsAt: Date | null = null;

  const isTrialRecord = !stored || stored.status === 'trialing';

  if (isTrialRecord) {
    // A brand-new workspace starts in a Growth trial without any billing call.
    trialEndsAt =
      stored?.trialEndsAt ?? addDays(workspaceCreatedAt, GROWTH_OS_TRIAL_DAYS);
    plan = stored?.plan ?? GROWTH_OS_TRIAL_PLAN;

    // The service's clock decides (in test runs a Stripe test clock, which runs ahead of the
    // wall clock). An expired card-free trial is pushed as status `trialing` with graceUntil set
    // (then canceled + readOnly); graceUntil/readOnly are never set on a running trial.
    const serviceSaysExpired =
      !!stored &&
      !stored.lookupKey &&
      (isDefinedDate(stored.graceUntil) || stored.readOnly === true);
    // The service confirmed "still trialing" after the wall-clock trial end: trust it.
    const confirmedAt = latestDate(stored?.updatedAt, stored?.syncedAt);
    const serviceSaysRunning =
      !!stored &&
      isDefinedNumber(stored.version) &&
      !serviceSaysExpired &&
      confirmedAt !== null &&
      confirmedAt >= trialEndsAt;

    // Without a word from the service the local clock is the fallback: trialEndsAt in the
    // past is an expired trial, never an active one.
    if (!serviceSaysExpired && (serviceSaysRunning || now < trialEndsAt)) {
      status = 'trialing';
      effectivePlan = plan;
    } else {
      // Missing entitlement after the trial = Starter (safe default).
      status = 'trial_expired';
      effectivePlan = 'starter';
      graceEndsAt = addDays(trialEndsAt, GROWTH_OS_GRACE_DAYS);
    }
  } else if (stored.status === 'active') {
    status = 'active';
    effectivePlan = stored.plan;
  } else if (stored.status === 'past_due') {
    // Keep the paid plan for a 7-day grace, then read-only.
    status = 'past_due';
    effectivePlan = stored.plan;
    graceEndsAt = addDays(stored.statusChangedAt ?? now, GROWTH_OS_GRACE_DAYS);
  } else {
    // canceled / unpaid: pause paid features (nothing is deleted).
    status = stored.status;
    effectivePlan = 'starter';
    const lapseDate =
      stored.currentPeriodEnd && stored.currentPeriodEnd < now
        ? stored.currentPeriodEnd
        : (stored.statusChangedAt ?? now);

    graceEndsAt = addDays(lapseDate, GROWTH_OS_GRACE_DAYS);
  }

  // The billing service knows the dunning clock: its grace date and readOnly
  // flag win over the local 7-day clock whenever they were sent.
  if (stored?.graceUntil && (!isTrialRecord || status === 'trial_expired')) {
    graceEndsAt = new Date(stored.graceUntil);
  }

  const isPastGrace = graceEndsAt !== null && now >= graceEndsAt;
  const localReadOnly =
    isPastGrace && (status === 'past_due' || unpaidAccess === 'read_only');
  const isReadOnly =
    stored && !isTrialRecord && typeof stored.readOnly === 'boolean'
      ? stored.readOnly
      : status === 'trial_expired'
        ? stored?.readOnly === true || localReadOnly
        : localReadOnly;

  // Display only (days left): the billing service's clock when it sent one that is not the wall clock.
  // Everything above (status, grace, read-only) stays on the wall clock and the service's fields.
  const displayNow = growthOsDisplayNow({
    serviceTime: stored?.serviceTime,
    receivedAt: stored?.updatedAt,
    wallNow: now,
  });

  const definition = GROWTH_OS_PLAN_DEFINITIONS[effectivePlan];
  // A paid subscription exists for the workspace (Stripe side), whatever the access level is now:
  //   active, past_due (dunning, also when read-only after the grace) and unpaid: yes
  //   trialing with a lookupKey: a plan bought during the trial (billing starts at trial end): yes
  //   trialing without a lookupKey (card-free trial), trial_expired, canceled, no row: no
  // The service keeps the remaining card-free trial days when a plan is bought with more than
  // ~2 days left: status stays `trialing` but a subscription (lookupKey) exists. The purchased
  // seats and features apply from then on.
  const hasSubscription =
    status === 'active' ||
    status === 'past_due' ||
    status === 'unpaid' ||
    (status === 'trialing' && !!stored?.lookupKey);
  const isPaying =
    status === 'active' ||
    status === 'past_due' ||
    (status === 'trialing' && !!stored?.lookupKey);
  const seatsPurchased = isPaying ? (stored?.seats ?? null) : null;

  const seatsAllowed =
    definition.maxSeats === null
      ? seatsPurchased
      : seatsPurchased === null
        ? definition.maxSeats
        : Math.min(definition.maxSeats, seatsPurchased);

  const features = {
    ...definition.features,
    ...(isPaying ? (stored?.featureOverrides ?? {}) : {}),
  };

  return {
    workspaceId,
    plan,
    effectivePlan,
    status,
    isTrial: status === 'trialing',
    trialEndsAt,
    trialDaysLeft:
      status === 'trialing' && trialEndsAt
        ? growthOsTrialDaysLeft(trialEndsAt, displayNow)
        : null,
    serviceTime: displayNow === now ? null : displayNow,
    graceEndsAt,
    isReadOnly,
    cancelAtPeriodEnd: stored?.cancelAtPeriodEnd === true,
    hasSubscription,
    interval: stored?.interval ?? null,
    currentPeriodEnd: stored?.currentPeriodEnd ?? null,
    seatsPurchased,
    seatsAllowed,
    maxPipelines: definition.maxPipelines,
    maxCustomFieldsPerObject: definition.maxCustomFieldsPerObject,
    apiRequestsPerMinute: features.api ? definition.apiRequestsPerMinute : 0,
    aiMonthlyCap: features.ai ? (stored?.aiMonthlyCap ?? aiMonthlyCap) : 0,
    features,
  };
};
