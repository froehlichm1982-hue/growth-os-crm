import { type APP_LOCALES, SOURCE_LOCALE } from 'twenty-shared/translations';

// Growth OS CRM ships German and English. Any locale value (stored user
// locale, x-locale header, Accept-Language) maps to one of the two:
// de* -> de-DE, anything else -> en.

export type GrowthOsServerLocale = 'de-DE' | 'en';

const isGerman = (value: string) => /^de(?:[-_]|$)/i.test(value.trim());

export const toGrowthOsServerLocale = (
  value: string | null | undefined,
): GrowthOsServerLocale =>
  typeof value === 'string' && isGerman(value) ? 'de-DE' : SOURCE_LOCALE;

// First language by q-weight (ties keep header order).
export const getGrowthOsLocaleFromAcceptLanguage = (
  header: string | string[] | null | undefined,
): GrowthOsServerLocale => {
  const raw = Array.isArray(header) ? header.join(',') : (header ?? '');
  const ranked = raw
    .split(',')
    .map((part, index) => {
      const [tag, ...params] = part.trim().split(';');
      const qParam = params.find((param) => param.trim().startsWith('q='));
      const q = qParam ? Number(qParam.trim().slice(2)) : 1;

      return { tag: tag.trim(), q: Number.isFinite(q) ? q : 0, index };
    })
    .filter((entry) => entry.tag !== '' && entry.tag !== '*' && entry.q > 0)
    .sort((a, b) => b.q - a.q || a.index - b.index);

  return toGrowthOsServerLocale(ranked[0]?.tag);
};

// Locale of a request without a signed-in user: the app's x-locale header
// (active UI language), else the browser's Accept-Language.
export const getGrowthOsRequestLocale = (headers: {
  [key: string]: string | string[] | undefined;
}): keyof typeof APP_LOCALES => {
  const xLocale = headers['x-locale'];

  if (typeof xLocale === 'string' && xLocale.trim() !== '') {
    return toGrowthOsServerLocale(xLocale);
  }

  return getGrowthOsLocaleFromAcceptLanguage(headers['accept-language']);
};

// Locale of an email: the recipient's stored locale first (in the given
// order), else English.
export const resolveGrowthOsRecipientLocale = (
  ...candidates: (string | null | undefined)[]
): keyof typeof APP_LOCALES => {
  const stored = candidates.find(
    (candidate) => typeof candidate === 'string' && candidate.trim() !== '',
  );

  return toGrowthOsServerLocale(stored);
};
