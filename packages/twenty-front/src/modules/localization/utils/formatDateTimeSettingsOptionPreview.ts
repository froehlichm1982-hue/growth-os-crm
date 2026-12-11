import { type Locale } from 'date-fns';

import { DateFormat } from '@/localization/constants/DateFormat';
import { DATE_TIME_SETTINGS_PREVIEW_DATE } from '@/localization/constants/DateTimeSettingsPreviewDate';
import { TimeFormat } from '@/localization/constants/TimeFormat';
import { detectDateFormat } from '@/localization/utils/detection/detectDateFormat';
import { detectTimeFormat } from '@/localization/utils/detection/detectTimeFormat';
import { formatDateTimeSettingsPreview } from '@/localization/utils/formatDateTimeSettingsPreview';

// Growth OS (rc9): in non-English interfaces the Settings > Experience examples
// use the locale's own date shape ("12. März 2024") for "System settings" and
// for the option whose order matches the locale. The other options keep their
// pattern (rendered with the locale's month names) so they stay distinct.
// Display only: the stored DateFormat / TimeFormat values are unchanged.

const isEnglishLocale = (locale: string | undefined) =>
  !locale || locale === 'pseudo-en' || locale.split('-')[0] === 'en';

const LONG_DATE_OPTIONS: Intl.DateTimeFormatOptions = {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
};

const getLocaleDateOrder = (locale: string): DateFormat | undefined => {
  const firstPart = new Intl.DateTimeFormat(locale, LONG_DATE_OPTIONS)
    .formatToParts(DATE_TIME_SETTINGS_PREVIEW_DATE)
    .find((part) => ['day', 'month', 'year'].includes(part.type))?.type;

  switch (firstPart) {
    case 'day':
      return DateFormat.DAY_FIRST;
    case 'month':
      return DateFormat.MONTH_FIRST;
    case 'year':
      return DateFormat.YEAR_FIRST;
    default:
      return undefined;
  }
};

const formatWithIntl = (
  locale: string,
  timeZone: string,
  options: Intl.DateTimeFormatOptions,
) => {
  try {
    return new Intl.DateTimeFormat(locale, { ...options, timeZone }).format(
      DATE_TIME_SETTINGS_PREVIEW_DATE,
    );
  } catch {
    return undefined;
  }
};

export const formatDateSettingsOptionPreview = ({
  dateFormat,
  timeZone,
  locale,
  localeCatalog,
}: {
  dateFormat: DateFormat;
  timeZone: string;
  locale: string | undefined;
  localeCatalog?: Locale;
}): string => {
  if (!isEnglishLocale(locale) && locale !== undefined) {
    const usesLocaleShape =
      dateFormat === DateFormat.SYSTEM ||
      getLocaleDateOrder(locale) === dateFormat;

    const localized = usesLocaleShape
      ? formatWithIntl(locale, timeZone, LONG_DATE_OPTIONS)
      : undefined;

    if (localized !== undefined) {
      return localized;
    }
  }

  const pattern =
    dateFormat === DateFormat.SYSTEM
      ? DateFormat[detectDateFormat()]
      : dateFormat;

  return formatDateTimeSettingsPreview({
    format: pattern,
    timeZone,
    localeCatalog,
  });
};

export const formatTimeSettingsOptionPreview = ({
  timeFormat,
  timeZone,
  locale,
  localeCatalog,
}: {
  timeFormat: TimeFormat;
  timeZone: string;
  locale: string | undefined;
  localeCatalog?: Locale;
}): string => {
  if (
    timeFormat === TimeFormat.SYSTEM &&
    !isEnglishLocale(locale) &&
    locale !== undefined
  ) {
    const localized = formatWithIntl(locale, timeZone, {
      hour: 'numeric',
      minute: '2-digit',
    });

    if (localized !== undefined) {
      return localized;
    }
  }

  const pattern =
    timeFormat === TimeFormat.SYSTEM
      ? TimeFormat[detectTimeFormat()]
      : timeFormat;

  return formatDateTimeSettingsPreview({
    format: pattern,
    timeZone,
    localeCatalog,
  });
};
