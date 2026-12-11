import { i18n } from '@lingui/core';

import {
  formatGrowthOsRecordHeroDate,
  getGrowthOsRecordHeroChipLabels,
} from '~/growth-os/record/growthOsRecordHeroText';
import { messages as deMessages } from '~/locales/generated/de-DE';
import { messages as enMessages } from '~/locales/generated/en';

describe('Growth OS record hero texts', () => {
  beforeAll(() => {
    i18n.load({ en: enMessages, 'de-DE': deMessages });
  });

  afterAll(() => i18n.activate('en'));

  it('reads English chip labels in English', () => {
    i18n.activate('en');
    expect(getGrowthOsRecordHeroChipLabels()).toEqual({
      revenue: 'Revenue',
      owner: 'Owner',
      close: 'Close',
    });
  });

  // rc9 browser check: "Revenue", "Owner", "Close" in the German UI.
  it('reads German chip labels in German', () => {
    i18n.activate('de-DE');
    expect(getGrowthOsRecordHeroChipLabels()).toEqual({
      revenue: 'Umsatz',
      owner: 'Verantwortlich',
      close: 'Abschluss',
    });
  });

  it('formats the close date in the interface locale', () => {
    expect(formatGrowthOsRecordHeroDate('2027-02-12', 'en')).toBe(
      '12 Feb 2027',
    );
    expect(formatGrowthOsRecordHeroDate('2027-02-12', 'de-DE')).toBe(
      '12. Feb. 2027',
    );
    expect(formatGrowthOsRecordHeroDate('', 'en')).toBe(null);
    expect(formatGrowthOsRecordHeroDate(null, 'en')).toBe(null);
  });
});
