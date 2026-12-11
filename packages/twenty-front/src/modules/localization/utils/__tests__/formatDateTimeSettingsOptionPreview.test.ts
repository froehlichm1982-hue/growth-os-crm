import { de, enUS } from 'date-fns/locale';

import { DateFormat } from '@/localization/constants/DateFormat';
import { TimeFormat } from '@/localization/constants/TimeFormat';
import {
  formatDateSettingsOptionPreview,
  formatTimeSettingsOptionPreview,
} from '@/localization/utils/formatDateTimeSettingsOptionPreview';

const timeZone = 'Europe/Berlin';

describe('formatDateSettingsOptionPreview', () => {
  // rc8 browser check: "Systemeinstellungen · März 12, 2024".
  it('shows the German date shape for System and the day-first option', () => {
    const german = (dateFormat: DateFormat) =>
      formatDateSettingsOptionPreview({
        dateFormat,
        timeZone,
        locale: 'de-DE',
        localeCatalog: de,
      });

    expect(german(DateFormat.SYSTEM)).toBe('12. März 2024');
    expect(german(DateFormat.DAY_FIRST)).toBe('12. März 2024');
    expect(german(DateFormat.MONTH_FIRST)).toBe('März 12, 2024');
    expect(german(DateFormat.YEAR_FIRST)).toBe('2024 März 12');
  });

  it('keeps the English patterns unchanged', () => {
    const english = (dateFormat: DateFormat) =>
      formatDateSettingsOptionPreview({
        dateFormat,
        timeZone,
        locale: 'en',
        localeCatalog: enUS,
      });

    expect(english(DateFormat.MONTH_FIRST)).toBe('Mar 12, 2024');
    expect(english(DateFormat.DAY_FIRST)).toBe('12 Mar, 2024');
    expect(english(DateFormat.YEAR_FIRST)).toBe('2024 Mar 12');
  });

  it('uses the locale order of other languages too', () => {
    expect(
      formatDateSettingsOptionPreview({
        dateFormat: DateFormat.SYSTEM,
        timeZone,
        locale: 'fr-FR',
      }),
    ).toBe('12 mars 2024');
  });
});

describe('formatTimeSettingsOptionPreview', () => {
  it('shows 24h for System in German', () => {
    expect(
      formatTimeSettingsOptionPreview({
        timeFormat: TimeFormat.SYSTEM,
        timeZone,
        locale: 'de-DE',
        localeCatalog: de,
      }),
    ).toBe('10:30');
  });

  it('keeps the fixed 24h and 12h patterns', () => {
    expect(
      formatTimeSettingsOptionPreview({
        timeFormat: TimeFormat.HOUR_24,
        timeZone,
        locale: 'de-DE',
        localeCatalog: de,
      }),
    ).toBe('10:30');
    expect(
      formatTimeSettingsOptionPreview({
        timeFormat: TimeFormat.HOUR_12,
        timeZone,
        locale: 'en',
        localeCatalog: enUS,
      }),
    ).toBe('10:30 AM');
  });
});
