import { isDefined } from 'twenty-shared/utils';

export type RecordIndexEmptyStateVariant = 'loading' | 'noRecord' | 'noMatch';

// Growth OS: while the record count is still loading, the index shows neither
// "Add your first …" nor "No … match your filters" (rc7 browser check: the
// no-match message flashed on every Companies load).
export const getRecordIndexEmptyStateVariant = (
  totalCount: number | null | undefined,
): RecordIndexEmptyStateVariant => {
  if (!isDefined(totalCount)) {
    return 'loading';
  }

  return totalCount === 0 ? 'noRecord' : 'noMatch';
};
