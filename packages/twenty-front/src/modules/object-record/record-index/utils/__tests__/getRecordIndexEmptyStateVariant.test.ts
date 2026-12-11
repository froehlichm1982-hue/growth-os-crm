import { getRecordIndexEmptyStateVariant } from '@/object-record/record-index/utils/getRecordIndexEmptyStateVariant';

describe('getRecordIndexEmptyStateVariant', () => {
  it('shows nothing while the count is loading', () => {
    expect(getRecordIndexEmptyStateVariant(undefined)).toBe('loading');
    expect(getRecordIndexEmptyStateVariant(null)).toBe('loading');
  });

  it('shows the first-record state when the object has no records', () => {
    expect(getRecordIndexEmptyStateVariant(0)).toBe('noRecord');
  });

  it('shows the no-match state only when records exist but filters hide them', () => {
    expect(getRecordIndexEmptyStateVariant(12)).toBe('noMatch');
  });
});
