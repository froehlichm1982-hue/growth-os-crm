import { type Locale } from 'date-fns';
import { formatInTimeZone } from 'date-fns-tz';

import { DATE_TIME_SETTINGS_PREVIEW_DATE } from '@/localization/constants/DateTimeSettingsPreviewDate';

// Growth OS: the date and time format examples in Settings > Experience use the
// interface language (month names, AM/PM), like the dates shown in records.
export const formatDateTimeSettingsPreview = ({
  format,
  timeZone,
  localeCatalog,
}: {
  format: string;
  timeZone: string;
  localeCatalog?: Locale;
}) =>
  formatInTimeZone(DATE_TIME_SETTINGS_PREVIEW_DATE, timeZone, format, {
    locale: localeCatalog,
  });
