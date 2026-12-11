import { formatGrowthOsEur } from '~/growth-os/plan/formatGrowthOsEur';

// rc8 browser check: "€24.00 pro Monat, netto" in the German UI.
describe('formatGrowthOsEur', () => {
  it('formats in German with comma and trailing euro sign', () => {
    expect(formatGrowthOsEur(24, { locale: 'de-DE' })).toMatch(/^24,00\s€$/);
    expect(formatGrowthOsEur(1234.5, { locale: 'de-DE' })).toMatch(
      /^1\.234,50\s€$/,
    );
  });

  it('formats in English with a leading euro sign', () => {
    expect(formatGrowthOsEur(24, { locale: 'en' })).toBe('€24.00');
    expect(formatGrowthOsEur(24, { locale: 'pseudo-en' })).toBe('€24.00');
  });

  it('can drop zero cents for plan prices', () => {
    expect(formatGrowthOsEur(24, { locale: 'en', dropZeroCents: true })).toBe(
      '€24',
    );
    expect(
      formatGrowthOsEur(24, { locale: 'de-DE', dropZeroCents: true }),
    ).toMatch(/^24\s€$/);
    expect(
      formatGrowthOsEur(20.833333, { locale: 'de-DE', dropZeroCents: true }),
    ).toMatch(/^20,83\s€$/);
  });
});
