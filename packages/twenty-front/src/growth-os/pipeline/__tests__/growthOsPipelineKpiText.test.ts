import { i18n } from '@lingui/core';
import { messages as deMessages } from '~/locales/generated/de-DE';
import { messages as enMessages } from '~/locales/generated/en';
import {
  formatGrowthOsKpiEur,
  getGrowthOsKpiMonthName,
  getGrowthOsPipelineKpiTexts,
} from '~/growth-os/pipeline/growthOsPipelineKpiText';

const DECEMBER = new Date(2026, 11, 11);

describe('Growth OS pipeline KPI texts', () => {
  beforeAll(() => {
    i18n.load({ en: enMessages, 'de-DE': deMessages });
  });

  afterAll(() => i18n.activate('en'));

  it('reads English in English', () => {
    i18n.activate('en');

    expect(
      getGrowthOsPipelineKpiTexts({ date: DECEMBER, wonCount: 1 }),
    ).toEqual({
      openPipeline: 'Open pipeline',
      openPipelineHint: 'across all open stages',
      openDeals: 'Open deals',
      openDealsHint: 'owned by your team',
      wonInMonth: 'Won in December',
      wonHint: '1 deal closed',
      avgDealSize: 'Avg. deal size',
      avgDealSizeHint: 'open deals',
    });
    expect(
      getGrowthOsPipelineKpiTexts({ date: DECEMBER, wonCount: 3 }).wonHint,
    ).toBe('3 deals closed');
  });

  it('reads German with a German month name in the German UI', () => {
    i18n.activate('de-DE');

    expect(
      getGrowthOsPipelineKpiTexts({ date: DECEMBER, wonCount: 1 }),
    ).toEqual({
      openPipeline: 'Offene Pipeline',
      openPipelineHint: 'über alle offenen Phasen',
      openDeals: 'Offene Deals',
      openDealsHint: 'bei deinem Team',
      wonInMonth: 'Gewonnen im Dezember',
      wonHint: '1 Deal abgeschlossen',
      avgDealSize: 'Ø Dealgröße',
      avgDealSizeHint: 'offene Deals',
    });
    expect(
      getGrowthOsPipelineKpiTexts({ date: DECEMBER, wonCount: 0 }).wonHint,
    ).toBe('0 Deals abgeschlossen');
  });

  it('formats months and amounts for the active locale', () => {
    expect(getGrowthOsKpiMonthName(DECEMBER, 'en')).toBe('December');
    expect(getGrowthOsKpiMonthName(DECEMBER, 'de-DE')).toBe('Dezember');
    expect(getGrowthOsKpiMonthName(new Date(2026, 2, 1), 'de-DE')).toBe('März');
    expect(formatGrowthOsKpiEur(1_500_000_000_000, 'en')).toBe('€1.5m');
    expect(formatGrowthOsKpiEur(1_500_000_000_000, 'de-DE')).toMatch(
      /^1,5\sMio\.\s€$/,
    );
    expect(formatGrowthOsKpiEur(null, 'en')).toBe('€0');
  });
});
