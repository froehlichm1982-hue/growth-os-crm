import { fromUrl } from '@lingui/detect-locale';
import { dynamicActivate } from '~/utils/i18n/dynamicActivate';
import {
  getNavigatorLanguages,
  readStoredGrowthOsLocale,
  resolveGrowthOsInitialLocale,
  storeGrowthOsLocale,
} from '~/growth-os/i18n/growthOsLocale';

// Growth OS: German for de* browsers, English otherwise; a ?locale= link or a
// stored DE|EN choice overrides detection (see growthOsLocale.ts). Signed-in
// users then switch to their stored workspace member locale.
export const initialI18nActivate = () => {
  const { locale, source } = resolveGrowthOsInitialLocale({
    urlLocale: fromUrl('locale'),
    storedLocale: readStoredGrowthOsLocale(),
    navigatorLanguages: getNavigatorLanguages(),
  });

  if (source === 'url') {
    storeGrowthOsLocale(locale);
  }

  dynamicActivate(locale);
};
