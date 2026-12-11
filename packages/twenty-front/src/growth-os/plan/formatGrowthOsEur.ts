import { i18n } from '@lingui/core';

// Growth OS (rc9): billing amounts in the interface language
// (DE "24,00 €", EN "€24.00"), not the browser or document language.
const toIntlLocale = (locale: string | undefined) =>
  !locale || locale === 'pseudo-en'
    ? 'en-GB'
    : locale === 'en'
      ? 'en-GB'
      : locale;

export const formatGrowthOsEur = (
  amount: number,
  {
    locale = i18n.locale,
    dropZeroCents = false,
  }: { locale?: string; dropZeroCents?: boolean } = {},
) => {
  const isWhole = Number.isInteger(amount);

  return new Intl.NumberFormat(toIntlLocale(locale), {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: dropZeroCents && isWhole ? 0 : 2,
    maximumFractionDigits: dropZeroCents && isWhole ? 0 : 2,
  }).format(amount);
};
