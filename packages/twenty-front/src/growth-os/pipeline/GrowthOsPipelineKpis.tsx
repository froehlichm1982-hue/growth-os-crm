import { useApolloCoreClient } from '@/object-metadata/hooks/useApolloCoreClient';
import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react';
import {
  formatGrowthOsKpiEur,
  getGrowthOsPipelineKpiTexts,
} from '~/growth-os/pipeline/growthOsPipelineKpiText';

// Growth OS CRM: slim KPI strip above the opportunities views (table and board).
// Reads server-side aggregates only; amounts are summed as stored (EUR demo data).

const OPEN_PIPELINE = gql`
  query GrowthOsOpenPipeline {
    opportunities(filter: { stage: { neq: CUSTOMER } }) {
      totalCount
      sumAmountAmountMicros
    }
  }
`;

const WON_SINCE = gql`
  query GrowthOsWonSince($since: DateTime!) {
    opportunities(
      filter: {
        and: [{ stage: { eq: CUSTOMER } }, { closeDate: { gte: $since } }]
      }
    ) {
      totalCount
      sumAmountAmountMicros
    }
  }
`;

type Aggregate = {
  opportunities?: { totalCount: number; sumAmountAmountMicros: number | null };
};

const StyledStrip = styled.div`
  display: grid;
  gap: 12px;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  padding: 14px 16px 6px;

  @media (max-width: 768px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    padding: 12px 12px 4px;
  }
`;

const StyledTile = styled.div`
  background: var(--c-bg);
  border: 1px solid var(--c-line);
  border-radius: var(--r-lg);
  box-shadow: var(--sh-xs);
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  overflow: hidden;
  padding: 14px 16px;
  position: relative;

  /* DS v2: CRM KPI edge (module tile gradient, 3px). */
  &::before {
    background: var(--gos-crm-tile);
    content: '';
    height: var(--gos-glow-edge-height);
    inset: 0 0 auto;
    position: absolute;
  }

  &:hover {
    box-shadow: var(--sh-sm);
  }
  transition: box-shadow var(--dur-2) var(--ease-out);
`;

const StyledLabel = styled.span`
  color: var(--c-ink-3);
  font-size: var(--fs-xs);
  font-weight: 500;
`;

const StyledValue = styled.span`
  color: var(--c-ink);
  font-family: var(--font-ui);
  font-size: var(--gos-text-3xl);
  font-variant-numeric: lining-nums tabular-nums;
  font-weight: var(--gos-kpi-weight);
  letter-spacing: var(--gos-kpi-tracking);
  line-height: var(--gos-kpi-leading);
`;

const StyledHint = styled.span`
  color: var(--c-ink-3);
  font-size: var(--fs-xs);

  &[data-tone='success'] {
    color: var(--c-success);
    font-weight: 600;
  }
`;

const startOfMonthIso = () => {
  const now = new Date();

  return new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
};

export const GrowthOsPipelineKpis = () => {
  // Re-render on language change; texts and formats follow i18n.locale.
  const { i18n } = useLingui();
  const client = useApolloCoreClient();
  const open = useQuery<Aggregate>(OPEN_PIPELINE, {
    client,
    fetchPolicy: 'cache-and-network',
  });
  const won = useQuery<Aggregate>(WON_SINCE, {
    client,
    variables: { since: startOfMonthIso() },
    fetchPolicy: 'cache-and-network',
  });

  const openCount = open.data?.opportunities?.totalCount ?? 0;
  const openSum = open.data?.opportunities?.sumAmountAmountMicros ?? 0;
  const wonCount = won.data?.opportunities?.totalCount ?? 0;
  const wonSum = won.data?.opportunities?.sumAmountAmountMicros ?? 0;

  if (!open.data && !won.data) {
    return null;
  }

  const locale = i18n.locale;
  const formatEur = (micros: number | null | undefined) =>
    formatGrowthOsKpiEur(micros, locale);
  const texts = getGrowthOsPipelineKpiTexts({ date: new Date(), wonCount });

  return (
    <StyledStrip data-testid="growth-os-pipeline-kpis">
      <StyledTile>
        <StyledLabel>{texts.openPipeline}</StyledLabel>
        <StyledValue>{formatEur(openSum)}</StyledValue>
        <StyledHint>{texts.openPipelineHint}</StyledHint>
      </StyledTile>
      <StyledTile>
        <StyledLabel>{texts.openDeals}</StyledLabel>
        <StyledValue>{openCount}</StyledValue>
        <StyledHint>{texts.openDealsHint}</StyledHint>
      </StyledTile>
      <StyledTile>
        <StyledLabel>{texts.wonInMonth}</StyledLabel>
        <StyledValue>{formatEur(wonSum)}</StyledValue>
        <StyledHint data-tone="success">{texts.wonHint}</StyledHint>
      </StyledTile>
      <StyledTile>
        <StyledLabel>{texts.avgDealSize}</StyledLabel>
        <StyledValue>
          {formatEur(openCount > 0 ? openSum / openCount : 0)}
        </StyledValue>
        <StyledHint>{texts.avgDealSizeHint}</StyledHint>
      </StyledTile>
    </StyledStrip>
  );
};
