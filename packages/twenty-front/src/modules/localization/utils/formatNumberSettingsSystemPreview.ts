import { NumberFormat } from '@/localization/constants/NumberFormat';
import { detectNumberFormat } from '@/localization/utils/detection/detectNumberFormat';
import { formatNumber } from '~/utils/format/formatNumber';

const NUMBER_SETTINGS_PREVIEW_VALUE = 1234.56;

// Growth OS (rc11): in non-English interfaces the "System settings" number
// example uses the interface locale (DE "1.234,56"), like the date examples.
// Display only: the stored NumberFormat value is unchanged.
export const formatNumberSettingsSystemPreview = (
  locale: string | undefined,
): string => {
  const isEnglish =
    !locale || locale === 'pseudo-en' || locale.split('-')[0] === 'en';

  if (!isEnglish) {
    try {
      return new Intl.NumberFormat(locale, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(NUMBER_SETTINGS_PREVIEW_VALUE);
    } catch {
      // Unknown locale: fall through to the detected format.
    }
  }

  return formatNumber(NUMBER_SETTINGS_PREVIEW_VALUE, {
    format: NumberFormat[detectNumberFormat()],
    decimals: 2,
  });
};
