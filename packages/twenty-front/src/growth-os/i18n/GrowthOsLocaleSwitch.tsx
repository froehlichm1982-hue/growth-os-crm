import { useLingui } from '@lingui/react/macro';

import {
  type GrowthOsLocale,
  storeGrowthOsLocale,
  toGrowthOsLocale,
} from '~/growth-os/i18n/growthOsLocale';
import { dynamicActivate } from '~/utils/i18n/dynamicActivate';

// Growth OS: DE|EN switch on the signed-out pages. The choice is stored in
// localStorage and overrides browser detection on the next visit; at sign-up it
// becomes the new user's stored locale (sign-up sends the active locale).
const OPTIONS: { locale: GrowthOsLocale; short: string; name: string }[] = [
  { locale: 'de-DE', short: 'DE', name: 'Deutsch' },
  { locale: 'en', short: 'EN', name: 'English' },
];

export const GrowthOsLocaleSwitch = () => {
  const { t, i18n } = useLingui();
  const active = toGrowthOsLocale(i18n.locale);

  const choose = (locale: GrowthOsLocale) => {
    storeGrowthOsLocale(locale);
    if (locale !== active) {
      void dynamicActivate(locale);
    }
  };

  return (
    <div
      className="gos-seg growth-os-locale-switch"
      role="group"
      aria-label={t`Language`}
      data-testid="growth-os-locale-switch"
    >
      {OPTIONS.map((option) => (
        <button
          key={option.locale}
          type="button"
          lang={option.locale}
          aria-pressed={option.locale === active}
          title={option.name}
          onClick={() => choose(option.locale)}
        >
          {option.short}
          <span className="growth-os-sr-only"> {option.name}</span>
        </button>
      ))}
    </div>
  );
};
