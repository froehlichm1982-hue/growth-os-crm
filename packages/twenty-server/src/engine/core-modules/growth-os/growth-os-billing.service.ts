import { Injectable, Logger } from '@nestjs/common';

import { UserInputError } from 'src/engine/core-modules/graphql/utils/graphql-errors.util';
import {
  GrowthOsBillingClient,
  GrowthOsBillingHttpError,
  type GrowthOsBillingSessionKind,
} from 'src/engine/core-modules/growth-os/growth-os-billing.client';
import { GrowthOsEntitlementService } from 'src/engine/core-modules/growth-os/growth-os-entitlement.service';
import { getGrowthOsConfig } from 'src/engine/core-modules/growth-os/growth-os.config';
import {
  getGrowthOsLookupKey,
  type GrowthOsBillingInterval,
  type GrowthOsPlan,
} from 'src/engine/core-modules/growth-os/growth-os-plan.constants';
import { GROWTH_OS_MESSAGE_SUB_CODE } from 'src/engine/core-modules/growth-os/growth-os-plan.exception';
import {
  growthOsBillingUnavailableMessage,
  growthOsIntervalConflictMessage,
} from 'src/engine/core-modules/growth-os/growth-os-plan.messages';
import { buildBillingPortalLink } from 'src/engine/core-modules/growth-os/utils/billing-portal-link.util';
import { parseGrowthOsEntitlementEvent } from 'src/engine/core-modules/growth-os/utils/parse-growth-os-entitlement-event.util';

export const INTERVAL_CONFLICT_MESSAGE_EN =
  'The billing interval can’t be changed here because your plan is combined with another Growth OS product. Please contact support@scalepoint-ventures.com and we will switch it for you.';
export const INTERVAL_CONFLICT_MESSAGE_DE =
  'Das Abrechnungsintervall lässt sich hier nicht ändern, weil dein Tarif mit einem weiteren Growth-OS-Produkt kombiniert ist. Schreib uns an support@scalepoint-ventures.com, dann stellen wir es für dich um.';

const RECONCILE_WINDOW_MS = 10 * 60_000;

// Live host since 7 Dec 2026 (CUTOVER-PLAN.md option C); crm. is a documented later option (A2).
const FALLBACK_APP_URL = 'https://go.crm.scalepoint-ventures.com';

// The host this CRM runs on is FRONTEND_URL (the apex of the deployment: go.crm.… live, crm.… if A2 is
// done later, see CUTOVER-PLAN.md). Unset, invalid or not https (local stack): the live default.
const appUrl = (): URL => {
  try {
    const url = new URL(process.env.FRONTEND_URL ?? '');

    // A local stack (http://localhost:3000) keeps the original default: the billing service only
    // accepts https return hosts (plus 127.0.0.1/localhost when it is not live).
    if (url.protocol === 'https:') return url;
  } catch {
    // fall through
  }

  return new URL(FALLBACK_APP_URL);
};

// Return targets are limited to this CRM's host and its workspace subdomains
// (<apex>, <workspace>.<apex>); the billing service checks it too (any host under scalepoint-ventures.com).
export const resolveBillingReturnUrl = (value?: string): string => {
  const app = appUrl();
  const APP_HOST = app.hostname.toLowerCase();
  const DEFAULT_RETURN_URL = `${app.origin}/settings/billing`;

  try {
    const url = new URL(value ?? '');
    const host = url.hostname;
    const own = host === APP_HOST || host.endsWith(`.${APP_HOST}`);
    const loopback = ['localhost', '127.0.0.1'].includes(host);

    if (
      (url.protocol === 'https:' && own) ||
      (url.protocol === 'http:' && loopback)
    ) {
      return url.toString();
    }
  } catch {
    // fall through
  }

  return DEFAULT_RETURN_URL;
};

// Orchestrates account creation, checkout/portal links and the initial
// entitlement against growth-os-billing (BILLING_PROVIDER=growth-os), or the
// local mock links (BILLING_PROVIDER=mock).
@Injectable()
export class GrowthOsBillingService {
  private readonly logger = new Logger(GrowthOsBillingService.name);

  constructor(
    private readonly client: GrowthOsBillingClient,
    private readonly entitlementService: GrowthOsEntitlementService,
  ) {}

  // POST /v1/accounts is idempotent (one account per product + workspace id); the
  // answer carries account_id and the current entitlement, which we store.
  async ensureAccount(workspaceId: string) {
    const known = await this.entitlementService.getBillingAccount(workspaceId);

    if (known || !this.client.isLive()) return known;

    const contact =
      await this.entitlementService.getBillingContact(workspaceId);
    const result = await this.client.request('POST', '/v1/accounts', {
      product: 'crm',
      external_user_id: workspaceId,
      email: contact?.email,
      name: contact?.workspaceName || contact?.name,
      locale: contact?.locale ?? 'en',
      trial: true,
      ...(getGrowthOsConfig().billingTestClock ? { test_clock: true } : {}),
    });

    if (typeof result?.account_id !== 'string') {
      throw new Error('growth-os-billing /v1/accounts returned no account_id');
    }

    const account = {
      workspaceId,
      accountId: result.account_id as string,
      organisationId: (result.organisation_id as string) ?? null,
      email: contact?.email ?? null,
      name: contact?.workspaceName || contact?.name || null,
      locale: contact?.locale ?? 'en',
    };

    await this.entitlementService.saveBillingAccount(account);

    await this.applyServiceState(account.accountId, result);

    return account;
  }

  // The service's answer (`{version, data}`) is the same state a push carries: apply it with the
  // same version ordering, so an older answer never overwrites a newer push.
  private async applyServiceState(
    accountId: string,
    result:
      | {
          version?: number;
          data?: unknown;
          serviceTime?: unknown;
          service_time?: unknown;
        }
      | undefined,
  ) {
    if (!result?.data) return;
    const raw = JSON.stringify({
      id: `evt_gos_${accountId}_${result.version ?? 0}`,
      type: 'entitlement.updated',
      version: result.version,
      createdAt: new Date().toISOString(),
      data: result.data,
      // Passed on when the service adds its clock to the answer (validated like a push).
      serviceTime: result.serviceTime ?? result.service_time ?? null,
    });
    const parsed = parseGrowthOsEntitlementEvent(raw);

    if (!parsed.ok) return;
    const outcome = await this.entitlementService.applyUpdate(parsed.update);

    // Same version as the last push (nothing changed in the state): the answer's serviceTime is still the
    // newer clock reading (GET /v1/entitlements carries it top-level), so keep the display clock current.
    if (outcome === 'duplicate') {
      await this.entitlementService.refreshServiceTime(
        parsed.update.workspaceId,
        parsed.update.eventId,
        parsed.update.serviceTime,
      );
    }
  }

  private readonly lastReconcile = new Map<string, number>();

  // Reconcile: pushes are the main channel, this catches a push that was lost (the outbox gave
  // up, the CRM was down for more than a day). When the plan page opens and the stored state is
  // older than 10 minutes, read GET /v1/entitlements once. Fire and forget, at most one read per
  // workspace per window; the next page read shows the result.
  reconcileSoon(workspaceId: string) {
    if (!this.client.isLive()) return;
    const last = this.lastReconcile.get(workspaceId) ?? 0;

    if (Date.now() - last < RECONCILE_WINDOW_MS) return;
    this.lastReconcile.set(workspaceId, Date.now());
    // A check that finds nothing to do (fresh, no account yet) does not use up the window.
    void this.reconcile(workspaceId)
      .then((outcome) => {
        if (outcome === 'fresh' || outcome === 'no-account')
          this.lastReconcile.delete(workspaceId);
      })
      .catch((error) => {
        this.logger.warn(`Reconcile failed for ${workspaceId}: ${error}`);
      });
  }

  async reconcile(workspaceId: string) {
    const syncedAt = await this.entitlementService.getSyncedAt(workspaceId);

    if (syncedAt && Date.now() - syncedAt.getTime() < RECONCILE_WINDOW_MS)
      return 'fresh';
    const account =
      await this.entitlementService.getBillingAccount(workspaceId);

    if (!account) return 'no-account'; // ensureAccountSoon creates it

    const result = await this.client.request('GET', '/v1/entitlements', {
      product: 'crm',
      external_user_id: workspaceId,
    });

    await this.applyServiceState(account.accountId, result);
    await this.entitlementService.markSynced(workspaceId);

    return 'reconciled';
  }

  // The billing service sends all billing mails to the account email, so it has to follow the
  // workspace owner: when the owner's email or name (or the workspace name) changed, call
  // POST /v1/accounts again. It is idempotent: an existing account is updated (email, name,
  // locale), no second trial, no second welcome mail. Nothing is sent when nothing changed, and
  // a failed call leaves the stored values behind so the next plan read retries.
  async syncContact(workspaceId: string) {
    if (!this.client.isLive()) return 'mock';
    const account =
      await this.entitlementService.getBillingAccount(workspaceId);

    if (!account)
      return (await this.ensureAccount(workspaceId)) ? 'created' : 'no-contact';

    const contact =
      await this.entitlementService.getBillingContact(workspaceId);

    if (!contact) return 'no-contact';
    const email = contact.email;
    const name = contact.workspaceName || contact.name || null;

    if (
      account.email === email &&
      (account.name ?? null) === name &&
      account.locale === contact.locale
    ) {
      return 'unchanged';
    }

    const result = await this.client.request('POST', '/v1/accounts', {
      product: 'crm',
      external_user_id: workspaceId,
      email,
      name: name ?? undefined,
      locale: contact.locale,
    });

    await this.entitlementService.saveBillingAccount({
      workspaceId,
      accountId:
        typeof result?.account_id === 'string'
          ? result.account_id
          : account.accountId,
      organisationId:
        (result?.organisation_id as string) ?? account.organisationId,
      email,
      name,
      locale: contact.locale,
    });
    await this.applyServiceState(account.accountId, result);

    return 'updated';
  }

  // Never throws (an email change must not fail because billing is unreachable).
  syncContactBestEffort(workspaceId: string) {
    return this.syncContact(workspaceId).catch((error) => {
      this.logger.warn(
        `Billing contact sync failed for ${workspaceId}: ${error}`,
      );

      return 'failed';
    });
  }

  private readonly lastContactCheck = new Map<string, number>();

  // On a plan read: catches a name change (and a retry after a failed sync). One check per
  // workspace every 5 minutes, fire and forget.
  syncContactSoon(workspaceId: string) {
    if (!this.client.isLive()) return;
    const last = this.lastContactCheck.get(workspaceId) ?? 0;

    if (Date.now() - last < 5 * 60_000) return;
    this.lastContactCheck.set(workspaceId, Date.now());
    void this.syncContactBestEffort(workspaceId).then((outcome) => {
      if (outcome === 'unchanged') this.lastContactCheck.delete(workspaceId);
    });
  }

  // A user changed their email: every workspace where they are the billing contact follows.
  async syncContactForUser(userId: string) {
    const workspaceIds =
      await this.entitlementService.getWorkspaceIdsOfUser(userId);

    for (const workspaceId of workspaceIds)
      await this.syncContactBestEffort(workspaceId);
  }

  private readonly lastEnsureAttempt = new Map<string, number>();

  // Self-healing: a workspace without a billing account (the service was down at signup, or the
  // workspace is older than the billing hook) gets one when its plan page is read. Fire and
  // forget, at most one attempt per workspace every 5 minutes; the next read shows the result.
  ensureAccountSoon(workspaceId: string) {
    if (!this.client.isLive()) return;
    const last = this.lastEnsureAttempt.get(workspaceId) ?? 0;

    if (Date.now() - last < 5 * 60_000) return;
    this.lastEnsureAttempt.set(workspaceId, Date.now());
    void this.ensureAccountBestEffort(workspaceId);
  }

  // Never throws: signup must not depend on the billing service being up.
  ensureAccountBestEffort(workspaceId: string) {
    return this.ensureAccount(workspaceId).catch((error) => {
      this.logger.warn(
        `Billing account creation failed for ${workspaceId}: ${error}`,
      );

      return null;
    });
  }

  async getSessionUrl(input: {
    kind: GrowthOsBillingSessionKind;
    workspaceId: string;
    plan: GrowthOsPlan;
    interval: GrowthOsBillingInterval;
    seats: number;
    returnUrl: string;
    reason?: string;
  }): Promise<string> {
    if (!this.client.isLive()) {
      return this.client.getMockSessionUrl(input);
    }

    const returnUrl = resolveBillingReturnUrl(input.returnUrl);
    const account = await this.ensureAccount(input.workspaceId).catch(
      () => null,
    );

    if (input.kind === 'portal') {
      // Billing links go only through the signed /portal link (portal-link.md).
      if (account) return buildBillingPortalLink(account.accountId);

      return getGrowthOsConfig().portalUrl;
    }

    try {
      if (input.kind === 'checkout') {
        const origin = new URL(returnUrl).origin;
        const result = await this.client.request(
          'POST',
          '/v1/checkout-sessions',
          {
            product: 'crm',
            external_user_id: input.workspaceId,
            price_lookup_key: getGrowthOsLookupKey(input.plan, input.interval),
            quantity: input.seats,
            success_url: `${origin}/settings/billing?checkout=success`,
            cancel_url: returnUrl,
            ...(account?.email ? { email: account.email } : {}),
            locale: account?.locale ?? 'en',
          },
        );

        // No `mode` is sent. The answer's mode is checkout (hosted payment page), confirm
        // (the service's plan-change page, the org already has a subscription) or noop
        // (nothing to pay: url is our success_url). The customer is redirected to `url` in all three cases.
        if (typeof result?.url === 'string') return result.url;
      } else {
        const result = await this.client.request(
          'POST',
          '/v1/portal-sessions',
          {
            product: 'crm',
            external_user_id: input.workspaceId,
            return_url: returnUrl,
            flow: input.kind === 'cancel' ? 'cancel' : 'payment_method',
            ...(input.reason ? { reason: input.reason } : {}),
          },
        );

        if (typeof result?.url === 'string') return result.url;
      }
    } catch (error) {
      if (
        input.kind === 'checkout' &&
        error instanceof GrowthOsBillingHttpError &&
        error.status === 409 &&
        error.code === 'interval_conflict'
      ) {
        // The interval was switched inside a combined plan: only support can change that.
        throw new UserInputError(
          account?.locale === 'de'
            ? INTERVAL_CONFLICT_MESSAGE_DE
            : INTERVAL_CONFLICT_MESSAGE_EN,
          {
            userFriendlyMessage: growthOsIntervalConflictMessage(),
            subCode: GROWTH_OS_MESSAGE_SUB_CODE,
          },
        );
      }
      this.logger.warn(`Billing session (${input.kind}) failed: ${error}`);
    }

    throw new UserInputError(
      'Billing is unavailable right now. Please try again in a few minutes.',
      {
        userFriendlyMessage: growthOsBillingUnavailableMessage(),
        subCode: GROWTH_OS_MESSAGE_SUB_CODE,
      },
    );
  }
}
