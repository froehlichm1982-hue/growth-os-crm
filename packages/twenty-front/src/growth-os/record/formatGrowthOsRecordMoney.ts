import { i18n } from '@lingui/core';
import { isDefined } from 'twenty-shared/utils';

import { getGrowthOsKpiIntlLocale } from '~/growth-os/pipeline/growthOsPipelineKpiText';

// Growth OS (rc9): amounts in the record hero follow the interface language
// (DE "1,5 Mio. €", EN "€1.5m"), like the billing and KPI amounts.
export const formatGrowthOsRecordMoney = (
  value: unknown,
  compact = true,
  locale: string | undefined = i18n.locale,
): string | null => {
  if (!isDefined(value) || typeof value !== 'object') return null;
  const v = value as { amountMicros?: number | null; currencyCode?: string };

  if (!isDefined(v.amountMicros)) return null;

  return new Intl.NumberFormat(getGrowthOsKpiIntlLocale(locale), {
    style: 'currency',
    currency: v.currencyCode || 'EUR',
    notation: compact ? 'compact' : 'standard',
    maximumFractionDigits: compact ? 1 : 0,
  }).format(v.amountMicros / 1_000_000);
};
