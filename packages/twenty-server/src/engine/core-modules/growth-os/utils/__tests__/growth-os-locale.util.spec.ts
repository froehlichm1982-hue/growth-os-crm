import {
  getGrowthOsLocaleFromAcceptLanguage,
  getGrowthOsRequestLocale,
  resolveGrowthOsRecipientLocale,
  toGrowthOsServerLocale,
} from 'src/engine/core-modules/growth-os/utils/growth-os-locale.util';

describe('growth-os-locale.util', () => {
  it.each([
    ['de', 'de-DE'],
    ['de-AT', 'de-DE'],
    ['en-US', 'en'],
    ['fr-FR', 'en'],
    ['', 'en'],
    [undefined, 'en'],
  ])('toGrowthOsServerLocale(%s) -> %s', (value, expected) => {
    expect(toGrowthOsServerLocale(value)).toBe(expected);
  });

  it.each([
    ['de-DE,de;q=0.9,en;q=0.8', 'de-DE'],
    ['de-AT', 'de-DE'],
    ['en-US,en;q=0.9,de;q=0.8', 'en'],
    ['fr-FR,fr;q=0.9', 'en'],
    ['en;q=0.5,de;q=0.9', 'de-DE'],
    ['*', 'en'],
    ['', 'en'],
    [undefined, 'en'],
  ])('Accept-Language %s -> %s', (header, expected) => {
    expect(getGrowthOsLocaleFromAcceptLanguage(header)).toBe(expected);
  });

  it('prefers the x-locale header over Accept-Language', () => {
    expect(
      getGrowthOsRequestLocale({
        'x-locale': 'en',
        'accept-language': 'de-DE',
      }),
    ).toBe('en');
    expect(getGrowthOsRequestLocale({ 'accept-language': 'de-DE' })).toBe(
      'de-DE',
    );
    expect(getGrowthOsRequestLocale({ 'x-locale': 'fr-FR' })).toBe('en');
  });

  it('uses the recipient stored locale, else English', () => {
    expect(resolveGrowthOsRecipientLocale('de-DE', 'en')).toBe('de-DE');
    expect(resolveGrowthOsRecipientLocale(undefined, 'de-DE')).toBe('de-DE');
    expect(resolveGrowthOsRecipientLocale(null, undefined)).toBe('en');
    expect(resolveGrowthOsRecipientLocale('fr-FR')).toBe('en');
  });
});
