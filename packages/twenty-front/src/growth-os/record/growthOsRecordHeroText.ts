import { i18n } from '@lingui/core';
import { t } from '@lingui/core/macro';

import { getGrowthOsKpiIntlLocale } from '~/growth-os/pipeline/growthOsPipelineKpiText';

// Growth OS (rc10): chip labels and dates in the record hero follow the
// interface language. Own context so they don't reuse "Owner"/"Close" from
// elsewhere ("Eigentümer", "Schließen").
export const getGrowthOsRecordHeroChipLabels = () => ({
  revenue: t({ message: 'Revenue', context: 'record hero chip' }),
  owner: t({ message: 'Owner', context: 'record hero chip' }),
  close: t({ message: 'Close', context: 'record hero chip: close date' }),
});

export const formatGrowthOsRecordHeroDate = (
  value: unknown,
  locale: string | undefined = i18n.locale,
): string | null =>
  typeof value === 'string' && value !== ''
    ? new Intl.DateTimeFormat(getGrowthOsKpiIntlLocale(locale), {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }).format(new Date(value))
    : null;
