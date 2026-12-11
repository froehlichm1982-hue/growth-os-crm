import { i18n } from '@lingui/core';
import { plural, t } from '@lingui/core/macro';

// Growth OS: texts and number/month formats of the opportunities KPI strip,
// in the interface language (rc7 browser check: they were English in German).

export const getGrowthOsKpiIntlLocale = (locale: string | undefined) =>
  !locale || locale === 'en' || locale === 'pseudo-en' ? 'en-GB' : locale;

export const formatGrowthOsKpiEur = (
  micros: number | null | undefined,
  locale: string | undefined = i18n.locale,
) =>
  new Intl.NumberFormat(getGrowthOsKpiIntlLocale(locale), {
    style: 'currency',
    currency: 'EUR',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format((micros ?? 0) / 1_000_000);

export const getGrowthOsKpiMonthName = (
  date: Date,
  locale: string | undefined = i18n.locale,
) =>
  new Intl.DateTimeFormat(getGrowthOsKpiIntlLocale(locale), {
    month: 'long',
  }).format(date);

export const getGrowthOsPipelineKpiTexts = ({
  date,
  wonCount,
}: {
  date: Date;
  wonCount: number;
}) => {
  const monthName = getGrowthOsKpiMonthName(date);

  return {
    openPipeline: t`Open pipeline`,
    openPipelineHint: t`across all open stages`,
    openDeals: t`Open deals`,
    openDealsHint: t`owned by your team`,
    wonInMonth: t`Won in ${monthName}`,
    wonHint: plural(wonCount, {
      one: '# deal closed',
      other: '# deals closed',
    }),
    avgDealSize: t`Avg. deal size`,
    avgDealSizeHint: t`open deals`,
  };
};
