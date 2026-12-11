import { APP_LOCALES } from 'twenty-shared/translations';

// Growth OS CRM ships two UI languages. Detection: German for any de* browser
// language, English for everything else. A manual choice (DE|EN switch, the
// Experience language picker, or ?locale=) overrides detection.

export type GrowthOsLocale =
  | typeof APP_LOCALES.en
  | (typeof APP_LOCALES)['de-DE'];

export const GROWTH_OS_LOCALES: GrowthOsLocale[] = [
  APP_LOCALES['de-DE'],
  APP_LOCALES.en,
];

export const GROWTH_OS_FALLBACK_LOCALE: GrowthOsLocale = APP_LOCALES.en;

// localStorage key, shared with upstream (LocalePicker writes it too).
export const GROWTH_OS_LOCALE_STORAGE_KEY = 'locale';

const isGerman = (value: string) => /^de(?:[-_]|$)/i.test(value.trim());

// Any language tag or stored value to one of the two UI languages.
export const toGrowthOsLocale = (
  value: string | null | undefined,
): GrowthOsLocale =>
  typeof value === 'string' && isGerman(value)
    ? APP_LOCALES['de-DE']
    : GROWTH_OS_FALLBACK_LOCALE;

// Browser detection: the user's first preferred language decides.
export const getGrowthOsLocaleFromLanguages = (
  languages: readonly string[] | null | undefined,
): GrowthOsLocale => {
  const first = (languages ?? []).find(
    (language) => typeof language === 'string' && language.trim() !== '',
  );

  return toGrowthOsLocale(first);
};

export const resolveGrowthOsInitialLocale = ({
  urlLocale,
  storedLocale,
  navigatorLanguages,
}: {
  urlLocale?: string | null;
  storedLocale?: string | null;
  navigatorLanguages?: readonly string[] | null;
}): { locale: GrowthOsLocale; source: 'url' | 'stored' | 'browser' } => {
  if (typeof urlLocale === 'string' && urlLocale.trim() !== '') {
    return { locale: toGrowthOsLocale(urlLocale), source: 'url' };
  }

  // Only a German or English choice counts; a leftover third language from
  // before Growth OS limited the picker falls back to detection.
  if (
    typeof storedLocale === 'string' &&
    /^(de|en)(?:[-_]|$)/i.test(storedLocale.trim())
  ) {
    return { locale: toGrowthOsLocale(storedLocale), source: 'stored' };
  }

  return {
    locale: getGrowthOsLocaleFromLanguages(navigatorLanguages),
    source: 'browser',
  };
};

export const getNavigatorLanguages = (): string[] => {
  if (typeof navigator === 'undefined') return [];

  if (Array.isArray(navigator.languages) && navigator.languages.length > 0) {
    return [...navigator.languages];
  }

  return navigator.language ? [navigator.language] : [];
};

export const readStoredGrowthOsLocale = (): string | null => {
  try {
    return localStorage.getItem(GROWTH_OS_LOCALE_STORAGE_KEY);
  } catch {
    return null;
  }
};

export const storeGrowthOsLocale = (locale: GrowthOsLocale) => {
  try {
    localStorage.setItem(GROWTH_OS_LOCALE_STORAGE_KEY, locale);
  } catch {
    // Private mode or storage disabled: the choice lasts for this page only.
  }
};

export const setDocumentLanguage = (locale: string) => {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = locale;
};
