// Service time ("serviceTime"): the billing service's own clock at push time. It is only sent when the
// service runs with PUSH_SERVICE_TIME=crm; in test mode it is the Stripe test clock's frozen_time,
// otherwise the wall clock. The CRM uses it for ONE thing: counting the trial days it SHOWS (plan page,
// sidebar trial card, grace banner). Access is never decided by it: trial expiry, grace, read-only,
// seats and features keep using the wall clock and the service's own fields (status, graceUntil,
// readOnly), so a wrong or forged service time can neither extend nor cut paid access.

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

// ISO 8601 date-time with an explicit zone (what the service sends: 2026-12-21T19:15:00Z).
const ISO_DATE_TIME =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:?\d{2})$/;

// A Stripe test clock can be moved far ahead of (or start before) the wall clock, but not by years.
export const GROWTH_OS_SERVICE_TIME_MAX_SKEW_MS = 3 * 365 * DAY_MS;

// A service time this close to the time the push arrived is the wall clock (live mode, or a test clock
// that was not moved): the CRM keeps counting on its own clock, so the days left keep going down.
export const GROWTH_OS_SERVICE_TIME_WALL_TOLERANCE_MS = 10 * MINUTE_MS;

const isSaneServiceTime = (date: Date, wallNow: Date) =>
  !Number.isNaN(date.getTime()) &&
  Math.abs(date.getTime() - wallNow.getTime()) <=
    GROWTH_OS_SERVICE_TIME_MAX_SKEW_MS;

// Strict date-time from the billing service (serviceTime, data.currentPeriodEnd): ISO 8601 with an
// explicit zone and within 3 years of the CRM's clock. Absent/null -> null; anything else 'invalid'.
export const parseGrowthOsBillingDateTime = (
  value: unknown,
  wallNow: Date,
): Date | null | 'invalid' => {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string' || !ISO_DATE_TIME.test(value)) return 'invalid';
  const date = new Date(value);

  return isSaneServiceTime(date, wallNow) ? date : 'invalid';
};

// Push field -> Date. Absent/null -> null. Anything else that is not a sane ISO date-time is ignored
// ('invalid'): the push itself still applies (the field is only a display hint).
export const parseGrowthOsServiceTime = parseGrowthOsBillingDateTime;

// The "now" for the trial display. Wall clock unless a stored service time differs from the moment the
// push was received by more than the tolerance (a Stripe test clock that was moved): then the frozen
// test clock time, like Stripe sees it.
export const growthOsDisplayNow = ({
  serviceTime,
  receivedAt,
  wallNow,
}: {
  serviceTime: Date | string | null | undefined;
  receivedAt: Date | string | null | undefined;
  wallNow: Date;
}): Date => {
  if (serviceTime === null || serviceTime === undefined) return wallNow;
  const service = new Date(serviceTime);

  if (!isSaneServiceTime(service, wallNow)) return wallNow;
  const received =
    receivedAt === null || receivedAt === undefined
      ? null
      : new Date(receivedAt);

  if (
    received &&
    !Number.isNaN(received.getTime()) &&
    Math.abs(service.getTime() - received.getTime()) <=
      GROWTH_OS_SERVICE_TIME_WALL_TOLERANCE_MS
  ) {
    return wallNow;
  }

  return service;
};
