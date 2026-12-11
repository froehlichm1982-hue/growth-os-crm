import { i18n } from '@lingui/core';

// Growth OS: object labels inside a sentence ("No companies match your
// filters"). German capitalizes every noun, so the label stays as it is there
// ("Keine Unternehmen …"); other languages get it in lower case.
const LOCALES_WITH_CAPITALIZED_NOUNS = ['de'];

export const formatObjectLabelForSentence = (
  label: string,
  locale: string | undefined = i18n.locale,
) => {
  const language = (locale ?? '').split('-')[0].toLowerCase();

  return LOCALES_WITH_CAPITALIZED_NOUNS.includes(language)
    ? label
    : label.toLowerCase();
};
