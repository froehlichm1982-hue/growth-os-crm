import { de, enUS } from 'date-fns/locale';

import { DateFormat } from '@/localization/constants/DateFormat';
import { TimeFormat } from '@/localization/constants/TimeFormat';
import { formatDateTimeSettingsPreview } from '@/localization/utils/formatDateTimeSettingsPreview';

describe('formatDateTimeSettingsPreview', () => {
  const timeZone = 'Europe/Berlin';

  it('formats the date examples in English', () => {
    expect(
      formatDateTimeSettingsPreview({
        format: DateFormat.MONTH_FIRST,
        timeZone,
        localeCatalog: enUS,
      }),
    ).toBe('Mar 12, 2024');
    expect(
      formatDateTimeSettingsPreview({
        format: TimeFormat.HOUR_12,
        timeZone,
        localeCatalog: enUS,
      }),
    ).toBe('10:30 AM');
  });

  it('formats the date and time examples in German', () => {
    const dayFirst = formatDateTimeSettingsPreview({
      format: DateFormat.DAY_FIRST,
      timeZone,
      localeCatalog: de,
    });
    const hour12 = formatDateTimeSettingsPreview({
      format: TimeFormat.HOUR_12,
      timeZone,
      localeCatalog: de,
    });

    expect(dayFirst).toBe('12 März, 2024');
    expect(dayFirst).not.toContain('Mar ');
    expect(hour12).not.toMatch(/AM|PM/);
    expect(
      formatDateTimeSettingsPreview({
        format: TimeFormat.HOUR_24,
        timeZone,
        localeCatalog: de,
      }),
    ).toBe('10:30');
  });

  it('falls back to English without a locale', () => {
    expect(
      formatDateTimeSettingsPreview({
        format: DateFormat.YEAR_FIRST,
        timeZone,
      }),
    ).toBe('2024 Mar 12');
  });
});
