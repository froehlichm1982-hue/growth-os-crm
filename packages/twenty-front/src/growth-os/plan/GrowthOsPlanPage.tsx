import { styled } from '@linaria/react';
import { useMutation } from '@apollo/client/react';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { t } from '@lingui/core/macro';
import { i18n } from '@lingui/core';
import { getGrowthOsErrorMessage } from '~/growth-os/plan/growthOsPlanLimitEvents';
import {
  getGrowthOsMeterCount,
  getGrowthOsPipelineMeterLabel,
  getGrowthOsUserMeterLabel,
} from '~/growth-os/plan/growthOsPlanMeterLabels';
import {
  GROWTH_OS_PLAN_AI_HIGHLIGHT,
  GROWTH_OS_PLAN_COPY,
} from '~/growth-os/plan/growthOsPlanCopy';
import { GrowthOsCancelPlanModal } from '~/growth-os/plan/GrowthOsCancelPlanModal';
import { GrowthOsSeatsStepper } from '~/growth-os/plan/GrowthOsSeatsStepper';
import { formatGrowthOsEur } from '~/growth-os/plan/formatGrowthOsEur';
import { SettingsPath } from 'twenty-shared/types';
import { getSettingsPath } from 'twenty-shared/utils';

import { SettingsPageContainer } from '@/settings/components/SettingsPageContainer';
import { SettingsPageLayout } from '@/settings/components/layout/SettingsPageLayout';
import { useSnackBar } from '@/ui/feedback/snack-bar-manager/hooks/useSnackBar';
import { Button } from 'twenty-ui/input';
import { Section } from 'twenty-ui/layout';
import { themeCssVariables } from 'twenty-ui/theme-constants';
import { H2Title } from 'twenty-ui/typography';
import { GROWTH_OS_PRICING } from 'twenty-shared/i18n';
import {
  GROWTH_OS_BILLING_SESSION_MUTATION,
  type GrowthOsPlanData,
  type GrowthOsPlanName,
} from '~/growth-os/plan/growthOsPlanGraphql';
import {
  formatGrowthOsDate,
  formatGrowthOsInvoiceDate,
  getGrowthOsNextInvoiceAt,
  getGrowthOsStatusLine,
  GROWTH_OS_PLAN_LABELS,
  useGrowthOsPlan,
} from '~/growth-os/plan/useGrowthOsPlan';

// Settings → Plan & Billing (Growth OS CRM). Plain English copy: the product
// is English-only and new Lingui ids are not in the compiled catalogs.

const StyledCurrent = styled.div`
  background: ${themeCssVariables.background.secondary};
  border: 1px solid ${themeCssVariables.border.color.medium};
  border-radius: 8px;
  display: flex;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[3]};
  padding: ${themeCssVariables.spacing[4]};
`;

const StyledCurrentHeader = styled.div`
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: ${themeCssVariables.spacing[2]};
  justify-content: space-between;
`;

const StyledPlanName = styled.div`
  color: ${themeCssVariables.font.color.primary};
  font-size: var(--gos-page-title-size);
  font-weight: var(--gos-page-title-weight);
  letter-spacing: var(--gos-page-title-tracking);
  line-height: var(--gos-page-title-leading);
`;

const StyledBadge = styled.span<{ tone: 'ok' | 'warn' | 'danger' }>`
  background: ${({ tone }) =>
    tone === 'ok'
      ? 'var(--gos-success-soft)'
      : tone === 'warn'
        ? 'var(--gos-warning-soft)'
        : 'var(--gos-danger-soft)'};
  border-radius: 999px;
  color: ${({ tone }) =>
    tone === 'ok'
      ? 'var(--gos-success-ink)'
      : tone === 'warn'
        ? 'var(--gos-warning-ink)'
        : 'var(--gos-danger-ink)'};
  font-size: ${themeCssVariables.font.size.sm};
  font-weight: ${themeCssVariables.font.weight.medium};
  padding: 2px 10px;
`;

const StyledMeters = styled.div`
  display: grid;
  gap: ${themeCssVariables.spacing[3]};
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
`;

const StyledMeter = styled.div`
  color: ${themeCssVariables.font.color.secondary};
  font-size: ${themeCssVariables.font.size.sm};

  strong {
    color: ${themeCssVariables.font.color.primary};
    display: block;
    font-size: ${themeCssVariables.font.size.lg};
    font-variant-numeric: tabular-nums;
    font-weight: ${themeCssVariables.font.weight.semiBold};
  }
`;

const StyledNote = styled.div<{ tone?: 'info' | 'warn' | 'danger' }>`
  background: ${({ tone }) =>
    tone === 'danger'
      ? 'var(--gos-danger-soft)'
      : tone === 'info'
        ? 'var(--gos-info-soft)'
        : 'var(--gos-warning-soft)'};
  border-radius: 6px;
  color: ${themeCssVariables.font.color.primary};
  font-size: ${themeCssVariables.font.size.md};
  line-height: 1.5;
  padding: ${themeCssVariables.spacing[3]};
`;

const StyledActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${themeCssVariables.spacing[2]};
`;

const StyledToggle = styled.div`
  background: ${themeCssVariables.background.tertiary};
  border-radius: 8px;
  display: inline-flex;
  gap: 2px;
  margin-bottom: ${themeCssVariables.spacing[3]};
  padding: 2px;

  button {
    background: transparent;
    border: none;
    border-radius: 6px;
    color: ${themeCssVariables.font.color.secondary};
    cursor: pointer;
    font: inherit;
    font-size: ${themeCssVariables.font.size.sm};
    padding: 6px 12px;
  }

  button[aria-pressed='true'] {
    background: ${themeCssVariables.background.primary};
    color: ${themeCssVariables.font.color.primary};
    font-weight: ${themeCssVariables.font.weight.medium};
  }
`;

const StyledPlans = styled.div`
  display: grid;
  gap: ${themeCssVariables.spacing[3]};
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
`;

const StyledPlanCard = styled.div<{ highlighted: boolean }>`
  /* DS: the recommended plan carries the aurora edge. */
  background: ${({ highlighted }) =>
    highlighted
      ? 'linear-gradient(var(--gos-surface), var(--gos-surface)) padding-box, var(--gos-gradient-aurora) border-box'
      : 'var(--gos-surface)'};
  border: ${({ highlighted }) =>
    highlighted ? '2px solid transparent' : '1px solid var(--gos-line)'};
  border-radius: var(--gos-radius-xl);
  box-shadow: var(--gos-shadow-xs);
  display: flex;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[2]};
  padding: ${themeCssVariables.spacing[4]};
  position: relative;
`;

const StyledRibbon = styled.span`
  background: var(--gos-primary);
  border-radius: var(--gos-radius-full);
  color: var(--gos-primary-ink);
  font-size: ${themeCssVariables.font.size.xs};
  font-weight: ${themeCssVariables.font.weight.semiBold};
  letter-spacing: 0.04em;
  padding: 2px 8px;
  position: absolute;
  right: 12px;
  text-transform: uppercase;
  top: -10px;
`;

const StyledPrice = styled.div`
  color: ${themeCssVariables.font.color.primary};
  font-size: 28px;
  font-weight: ${themeCssVariables.font.weight.semiBold};

  span {
    color: ${themeCssVariables.font.color.tertiary};
    font-size: ${themeCssVariables.font.size.sm};
    font-weight: ${themeCssVariables.font.weight.regular};
  }
`;

const StyledList = styled.ul`
  color: ${themeCssVariables.font.color.secondary};
  flex: 1;
  font-size: ${themeCssVariables.font.size.md};
  line-height: 1.6;
  margin: 0;
  padding-left: 18px;
`;

const StyledFine = styled.p`
  color: ${themeCssVariables.font.color.tertiary};
  font-size: ${themeCssVariables.font.size.sm};
  line-height: 1.5;
  margin: ${themeCssVariables.spacing[3]} 0 0;
`;

const PLAN_RANK: Record<GrowthOsPlanName, number> = {
  starter: 0,
  growth: 1,
  scale: 2,
};

const toneFor = (plan: GrowthOsPlanData) =>
  plan.isReadOnly
    ? 'danger'
    : plan.status === 'active' || plan.status === 'trialing'
      ? 'ok'
      : 'warn';

export const GrowthOsPlanPage = () => {
  const { plan, refetch } = useGrowthOsPlan();
  const userCount = plan
    ? getGrowthOsMeterCount(plan.seatsUsed, plan.seatsAllowed)
    : 0;
  const pipelineCount = plan
    ? getGrowthOsMeterCount(plan.pipelines, plan.maxPipelines)
    : 0;
  const nextInvoiceDate = formatGrowthOsInvoiceDate(
    plan ? getGrowthOsNextInvoiceAt(plan) : null,
  );
  const [interval, setInterval] = useState<'month' | 'year'>('month');
  const [requestSession, { loading }] = useMutation<{
    growthOsBillingSessionUrl: string;
  }>(GROWTH_OS_BILLING_SESSION_MUTATION);
  const { enqueueErrorSnackBar, enqueueInfoSnackBar } = useSnackBar();
  const [isCancelOpen, setIsCancelOpen] = useState(false);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const isReturningFromCheckout = searchParams.get('checkout') === 'success';

  // After checkout the plan flips when the signed billing event lands: poll for a minute.
  useEffect(() => {
    if (!isReturningFromCheckout) return;
    const timer = window.setInterval(() => void refetch(), 3000);
    const stop = window.setTimeout(() => window.clearInterval(timer), 60000);

    return () => {
      window.clearInterval(timer);
      window.clearTimeout(stop);
    };
  }, [isReturningFromCheckout, refetch]);

  const openSession = async (
    kind: 'checkout' | 'portal' | 'cancel',
    targetPlan?: GrowthOsPlanName,
  ) => {
    try {
      const result = await requestSession({
        variables: {
          kind,
          plan: targetPlan,
          interval,
          returnUrl: window.location.href,
        },
      });
      const url = result.data?.growthOsBillingSessionUrl;

      if (url) {
        window.open(url, '_blank', 'noopener,noreferrer');
        await refetch();
      }
    } catch (error) {
      enqueueErrorSnackBar({
        message: getGrowthOsErrorMessage(
          error,
          t`Couldn’t open billing. Try again in a moment.`,
        ),
      });
    }
  };

  // The server lists `ai` only with GROWTH_OS_AI_ENABLED=true.
  const isAiListed = plan?.catalog.featureLabels.ai !== undefined;

  const isPaying =
    plan?.status === 'active' ||
    plan?.status === 'past_due' ||
    plan?.hasSubscription === true;

  return (
    <SettingsPageLayout
      title={t`Plan & Billing`}
      links={[
        { children: t`Workspace`, href: getSettingsPath(SettingsPath.General) },
        { children: t`Plan & Billing` },
      ]}
    >
      <SettingsPageContainer>
        {plan && (
          <Section>
            <H2Title
              title={t`Current plan`}
              description={t`What your workspace can use right now.`}
            />
            <StyledCurrent data-testid="growth-os-current-plan">
              <StyledCurrentHeader>
                <StyledPlanName>
                  {plan.isTrial && !plan.hasSubscription
                    ? t`${GROWTH_OS_PLAN_LABELS[plan.effectivePlan]} trial`
                    : plan.status === 'active' ||
                        plan.status === 'past_due' ||
                        plan.hasSubscription
                      ? GROWTH_OS_PLAN_LABELS[plan.plan]
                      : t`${GROWTH_OS_PLAN_LABELS[plan.effectivePlan]} (no active plan)`}
                </StyledPlanName>
                <StyledBadge tone={toneFor(plan)}>
                  {getGrowthOsStatusLine(plan)}
                </StyledBadge>
              </StyledCurrentHeader>
              {isReturningFromCheckout && (
                <StyledNote tone="info" data-testid="growth-os-checkout-return">
                  {plan.status === 'active' || plan.hasSubscription
                    ? t`Thank you. Your plan is active.`
                    : t`Thank you. We are activating your plan. This takes a few seconds.`}
                  {(plan.status === 'active' || plan.hasSubscription) && (
                    <button
                      type="button"
                      className="gos-linklike"
                      onClick={() => setSearchParams({}, { replace: true })}
                    >
                      {t`Dismiss`}
                    </button>
                  )}
                </StyledNote>
              )}
              {nextInvoiceDate !== '' && (
                <StyledNote tone="info" data-testid="growth-os-next-invoice">
                  {t`Next invoice on ${nextInvoiceDate}`}
                </StyledNote>
              )}
              {plan.cancelAtPeriodEnd && !plan.isReadOnly && (
                <StyledNote data-testid="growth-os-cancel-scheduled">
                  {t`Your plan is cancelled. You keep full access until ${formatGrowthOsDate(plan.currentPeriodEnd)}, then your workspace becomes read-only after 7 days. Nothing is deleted.`}{' '}
                  <button
                    type="button"
                    className="gos-linklike"
                    style={{ minHeight: 44 }}
                    onClick={() => openSession('cancel')}
                    data-testid="growth-os-keep-plan"
                  >
                    {t`Keep my plan`}
                  </button>
                </StyledNote>
              )}
              {plan.isTrial && plan.hasSubscription && (
                <StyledNote
                  tone="info"
                  data-testid="growth-os-trial-subscribed"
                >
                  {t`Your ${GROWTH_OS_PLAN_LABELS[plan.plan]} plan is set up. Your free trial continues until ${formatGrowthOsDate(plan.trialEndsAt)}, then billing starts.`}
                </StyledNote>
              )}
              {plan.isTrial && !plan.hasSubscription && (
                <StyledNote tone="info">
                  {t`You are trying every Growth feature free until ${formatGrowthOsDate(plan.trialEndsAt)}. No card needed. Pick a plan before then to keep email sync, workflows and more than 3 users.`}
                </StyledNote>
              )}
              {!plan.isTrial &&
                plan.effectivePlan !== plan.plan &&
                !plan.isReadOnly && (
                  <StyledNote>
                    {t`Paid features are paused and nothing has been deleted. Your workspace uses Starter limits until ${formatGrowthOsDate(plan.graceEndsAt)}, then becomes read-only (view and export only).`}
                  </StyledNote>
                )}
              {plan.status === 'past_due' && !plan.isReadOnly && (
                <StyledNote>
                  {t`The last payment failed. Update your payment method by ${formatGrowthOsDate(plan.graceEndsAt)} to avoid read-only mode.`}
                </StyledNote>
              )}
              {plan.isReadOnly && (
                <StyledNote tone="danger">
                  {t`This workspace is read-only. You can still view and export all data. Choose a plan to edit again. Nothing has been deleted.`}
                </StyledNote>
              )}
              <StyledMeters>
                <StyledMeter>
                  <strong>
                    {plan.seatsUsed}
                    {plan.seatsAllowed === null
                      ? ''
                      : ` / ${plan.seatsAllowed}`}
                  </strong>
                  {getGrowthOsUserMeterLabel(userCount)}
                  {plan.pendingInvitations > 0
                    ? ` ${t`(+${plan.pendingInvitations} invited)`}`
                    : ''}
                </StyledMeter>
                <StyledMeter>
                  <strong>
                    {plan.pipelines}
                    {plan.maxPipelines === null
                      ? ''
                      : ` / ${plan.maxPipelines}`}
                  </strong>
                  {getGrowthOsPipelineMeterLabel(pipelineCount)}
                </StyledMeter>
                <StyledMeter>
                  <strong>
                    {plan.features.emailCalendarSync ? t`On` : t`Off`}
                  </strong>
                  {t`Email & calendar sync`}
                </StyledMeter>
                <StyledMeter>
                  <strong>{plan.features.workflows ? t`On` : t`Off`}</strong>
                  {t`Workflows`}
                </StyledMeter>
                <StyledMeter>
                  <strong>
                    {plan.apiRequestsPerMinute > 0
                      ? t`${plan.apiRequestsPerMinute}/min`
                      : t`Off`}
                  </strong>
                  API
                </StyledMeter>
              </StyledMeters>
              <StyledActions>
                {isPaying ? (
                  <Button
                    title={t`Manage billing`}
                    variant="primary"
                    accent="blue"
                    disabled={loading}
                    onClick={() => openSession('portal')}
                  />
                ) : (
                  <Button
                    title={t`Upgrade to Growth`}
                    variant="primary"
                    accent="blue"
                    disabled={loading}
                    onClick={() => openSession('checkout', 'growth')}
                  />
                )}
              </StyledActions>
              {isPaying && (
                <GrowthOsSeatsStepper
                  plan={plan}
                  loading={loading}
                  onOpenPortal={() => openSession('portal')}
                />
              )}
              {plan.status === 'active' &&
                !plan.isTrial &&
                !plan.cancelAtPeriodEnd && (
                  <button
                    type="button"
                    className="growth-os-linklike"
                    style={{ alignSelf: 'flex-start', minHeight: 44 }}
                    onClick={() => setIsCancelOpen(true)}
                    data-testid="growth-os-cancel-plan"
                  >
                    {t`Cancel plan`}
                  </button>
                )}
              {isCancelOpen && (
                <GrowthOsCancelPlanModal
                  plan={plan}
                  onClose={() => {
                    setIsCancelOpen(false);
                    void refetch();
                  }}
                  onExport={() => {
                    setIsCancelOpen(false);
                    navigate('/objects/companies');
                    enqueueInfoSnackBar({
                      message: t`Open Options, then Export, on any list to download a CSV.`,
                    });
                  }}
                />
              )}
            </StyledCurrent>
          </Section>
        )}
        <Section>
          <H2Title
            title={t`Plans`}
            description={t`Net prices per user and month. VAT is added at checkout, where you can enter your VAT ID. Yearly billing = 2 months free.`}
          />
          <StyledToggle role="group" aria-label={t`Billing interval`}>
            <button
              type="button"
              aria-pressed={interval === 'month'}
              onClick={() => setInterval('month')}
            >
              {t`Monthly`}
            </button>
            <button
              type="button"
              aria-pressed={interval === 'year'}
              onClick={() => setInterval('year')}
            >
              {t`Yearly · 2 months free`}
            </button>
          </StyledToggle>
          <StyledPlans>
            {GROWTH_OS_PRICING.plans.map((entry) => {
              const isCurrent = isPaying && plan?.plan === entry.plan;
              const isUpgrade =
                !plan ||
                !isPaying ||
                PLAN_RANK[entry.plan] > PLAN_RANK[plan.plan];
              const monthly =
                interval === 'year'
                  ? entry.priceYearlyEur / 12
                  : entry.priceMonthlyEur;
              const yearlyPrice = formatGrowthOsEur(entry.priceYearlyEur, {
                dropZeroCents: true,
              });

              return (
                <StyledPlanCard
                  key={entry.plan}
                  highlighted={entry.plan === 'growth'}
                  data-testid={`growth-os-plan-${entry.plan}`}
                >
                  {entry.plan === 'growth' && (
                    <StyledRibbon>{t`Recommended`}</StyledRibbon>
                  )}
                  <H2Title
                    title={entry.label}
                    description={i18n._(
                      GROWTH_OS_PLAN_COPY[entry.plan].tagline,
                    )}
                  />
                  <StyledPrice>
                    {formatGrowthOsEur(monthly, { dropZeroCents: true })}
                    <span>
                      {' '}
                      {t`/ user / month`}
                      {interval === 'year'
                        ? ` · ${t`${yearlyPrice} billed yearly`}`
                        : ''}
                    </span>
                  </StyledPrice>
                  <StyledList>
                    {GROWTH_OS_PLAN_COPY[entry.plan].highlights.map(
                      (highlight) => (
                        <li key={highlight.id}>{i18n._(highlight)}</li>
                      ),
                    )}
                    {isAiListed &&
                      plan?.catalog.plans.find(
                        (catalogPlan) => catalogPlan.plan === entry.plan,
                      )?.features.ai === true && (
                        <li key="ai">{i18n._(GROWTH_OS_PLAN_AI_HIGHLIGHT)}</li>
                      )}
                  </StyledList>
                  <Button
                    fullWidth
                    title={
                      isCurrent
                        ? t`Current plan`
                        : isUpgrade
                          ? t`Choose ${entry.label}`
                          : t`Switch to ${entry.label}`
                    }
                    variant={entry.plan === 'growth' ? 'primary' : 'secondary'}
                    accent={entry.plan === 'growth' ? 'blue' : 'default'}
                    disabled={isCurrent || loading}
                    onClick={() =>
                      openSession(isPaying ? 'portal' : 'checkout', entry.plan)
                    }
                  />
                </StyledPlanCard>
              );
            })}
          </StyledPlans>
          <StyledFine>
            {t`${GROWTH_OS_PRICING.trialDays}-day Growth trial, no card required. After the trial, unpaid workspaces keep Starter limits for 7 days and then become read-only; data is never deleted automatically and can always be exported. Billed by ScalePoint Ventures Oy.`}
          </StyledFine>
        </Section>
      </SettingsPageContainer>
    </SettingsPageLayout>
  );
};
