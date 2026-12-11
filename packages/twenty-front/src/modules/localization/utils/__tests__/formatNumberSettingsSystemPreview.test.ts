import { formatNumberSettingsSystemPreview } from '@/localization/utils/formatNumberSettingsSystemPreview';

describe('formatNumberSettingsSystemPreview', () => {
  // rc10 browser check: "Systemeinstellungen · 1,234.56" in the German UI.
  it('uses the German number format in the German UI', () => {
    expect(formatNumberSettingsSystemPreview('de-DE')).toBe('1.234,56');
  });

  it('uses the locale format of other languages', () => {
    expect(formatNumberSettingsSystemPreview('fr-FR')).toMatch(/^1\s234,56$/);
  });

  it('keeps the detected format in English', () => {
    expect(formatNumberSettingsSystemPreview('en')).toBe('1,234.56');
  });
});
