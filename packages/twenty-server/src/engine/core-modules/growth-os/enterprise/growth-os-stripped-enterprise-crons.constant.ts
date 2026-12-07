// Growth OS CRM is AGPL-only: scripts/strip-enterprise.ts replaces the Enterprise-licensed code with stubs that throw.
// These crons (registered by cron-register-all) only exist as such stubs, so the stripped build skips them with one
// debug line instead of logging "Failed to register ... cron job" on every boot. `strip-enterprise --check` fails when a
// cron command that is a stub is missing here, or when a name here is not a stub any more.
export const GROWTH_OS_STRIPPED_ENTERPRISE_CRON_NAMES: ReadonlySet<string> =
  new Set([
    'EventLogCleanup',
    'EnterpriseKeyValidation',
    // Only registered when SIGNING_KEY_ROTATION_DAYS / IS_BILLING_ENABLED are set (both off in production).
    'RotateSigningKeys',
    'ApplicationRecurringCharge',
  ]);
