import { formatObjectLabelForSentence } from '@/object-record/record-table/empty-state/utils/formatObjectLabelForSentence';

describe('formatObjectLabelForSentence', () => {
  it('lowercases the label inside an English sentence', () => {
    expect(formatObjectLabelForSentence('Companies', 'en')).toBe('companies');
    expect(formatObjectLabelForSentence('Companies', 'pseudo-en')).toBe(
      'companies',
    );
  });

  // rc7 browser check: "Keine unternehmen passen zu deinen Filtern".
  it('keeps German nouns capitalized', () => {
    expect(formatObjectLabelForSentence('Unternehmen', 'de-DE')).toBe(
      'Unternehmen',
    );
    expect(formatObjectLabelForSentence('Verkaufschancen', 'de')).toBe(
      'Verkaufschancen',
    );
  });
});
