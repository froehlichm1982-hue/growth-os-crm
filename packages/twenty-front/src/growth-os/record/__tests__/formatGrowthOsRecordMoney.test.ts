import { formatGrowthOsRecordMoney } from '~/growth-os/record/formatGrowthOsRecordMoney';

describe('formatGrowthOsRecordMoney', () => {
  const revenue = { amountMicros: 2_500_000_000_000, currencyCode: 'EUR' };
  const amount = { amountMicros: 25_900_000_000, currencyCode: 'EUR' };

  it('formats English with a leading currency sign', () => {
    expect(formatGrowthOsRecordMoney(revenue, true, 'en')).toBe('€2.5m');
    expect(formatGrowthOsRecordMoney(amount, false, 'en')).toBe('€25,900');
  });

  it('formats German in the interface locale', () => {
    expect(formatGrowthOsRecordMoney(revenue, true, 'de-DE')).toMatch(
      /^2,5\sMio\.\s€$/,
    );
    expect(formatGrowthOsRecordMoney(amount, false, 'de-DE')).toMatch(
      /^25\.900\s€$/,
    );
  });

  it('keeps other currencies and ignores missing amounts', () => {
    expect(
      formatGrowthOsRecordMoney(
        { amountMicros: 1_000_000, currencyCode: 'USD' },
        false,
        'en',
      ),
    ).toBe('US$1');
    expect(formatGrowthOsRecordMoney({ amountMicros: null }, false, 'en')).toBe(
      null,
    );
    expect(formatGrowthOsRecordMoney(undefined, false, 'en')).toBe(null);
  });
});
