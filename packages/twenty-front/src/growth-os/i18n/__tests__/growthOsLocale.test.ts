import {
  getGrowthOsLocaleFromLanguages,
  resolveGrowthOsInitialLocale,
  setDocumentLanguage,
  toGrowthOsLocale,
} from '~/growth-os/i18n/growthOsLocale';

describe('getGrowthOsLocaleFromLanguages', () => {
  it.each([
    [['de'], 'de-DE'],
    [['de-AT', 'en'], 'de-DE'],
    [['de-CH'], 'de-DE'],
    [['en-US', 'de'], 'en'],
    [['fr'], 'en'],
    [['fr-FR', 'de-DE'], 'en'],
    [[], 'en'],
    [['', 'de'], 'de-DE'],
  ])('%j -> %s', (languages, expected) => {
    expect(getGrowthOsLocaleFromLanguages(languages)).toBe(expected);
  });

  it('falls back to English without a list', () => {
    expect(getGrowthOsLocaleFromLanguages(undefined)).toBe('en');
    expect(getGrowthOsLocaleFromLanguages(null)).toBe('en');
  });
});

describe('toGrowthOsLocale', () => {
  it('maps any stored value to German or English only', () => {
    expect(toGrowthOsLocale('de-DE')).toBe('de-DE');
    expect(toGrowthOsLocale('de_AT')).toBe('de-DE');
    expect(toGrowthOsLocale('en')).toBe('en');
    expect(toGrowthOsLocale('fr-FR')).toBe('en');
    expect(toGrowthOsLocale('pseudo-en')).toBe('en');
    expect(toGrowthOsLocale('denmark')).toBe('en');
    expect(toGrowthOsLocale(undefined)).toBe('en');
  });
});

describe('resolveGrowthOsInitialLocale', () => {
  it('detects from the browser when nothing is stored', () => {
    expect(
      resolveGrowthOsInitialLocale({ navigatorLanguages: ['de-AT'] }),
    ).toEqual({ locale: 'de-DE', source: 'browser' });
    expect(
      resolveGrowthOsInitialLocale({ navigatorLanguages: ['fr-FR'] }),
    ).toEqual({ locale: 'en', source: 'browser' });
  });

  it('a stored choice overrides the browser', () => {
    expect(
      resolveGrowthOsInitialLocale({
        storedLocale: 'en',
        navigatorLanguages: ['de-DE'],
      }),
    ).toEqual({ locale: 'en', source: 'stored' });
    expect(
      resolveGrowthOsInitialLocale({
        storedLocale: 'de-DE',
        navigatorLanguages: ['en-US'],
      }),
    ).toEqual({ locale: 'de-DE', source: 'stored' });
  });

  it('a ?locale= link overrides both', () => {
    expect(
      resolveGrowthOsInitialLocale({
        urlLocale: 'de',
        storedLocale: 'en',
        navigatorLanguages: ['en-US'],
      }),
    ).toEqual({ locale: 'de-DE', source: 'url' });
  });

  it('ignores a stored third language and detects instead', () => {
    expect(
      resolveGrowthOsInitialLocale({
        storedLocale: 'fr-FR',
        navigatorLanguages: ['de'],
      }),
    ).toEqual({ locale: 'de-DE', source: 'browser' });
    expect(
      resolveGrowthOsInitialLocale({
        storedLocale: 'fr-FR',
        navigatorLanguages: ['fr-FR'],
      }),
    ).toEqual({ locale: 'en', source: 'browser' });
  });
});

describe('setDocumentLanguage', () => {
  it('sets <html lang>', () => {
    setDocumentLanguage('de-DE');
    expect(document.documentElement.lang).toBe('de-DE');
    setDocumentLanguage('en');
    expect(document.documentElement.lang).toBe('en');
  });
});
