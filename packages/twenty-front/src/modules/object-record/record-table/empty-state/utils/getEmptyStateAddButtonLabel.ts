import { CoreObjectNameSingular } from 'twenty-shared/types';
import { t } from '@lingui/core/macro';

import { formatObjectLabelForSentence } from '@/object-record/record-table/empty-state/utils/formatObjectLabelForSentence';

// Growth OS (rc9): the empty-state add button is sentence case like the
// heading above it ("Add a company", not "Add a Company"), with the right
// article per standard object ("Add an opportunity").
export const getEmptyStateAddButtonLabel = (
  objectNameSingular: string,
  objectLabelSingular: string,
) => {
  switch (objectNameSingular) {
    case CoreObjectNameSingular.Person:
      return t`Add a person`;
    case CoreObjectNameSingular.Company:
      return t`Add a company`;
    case CoreObjectNameSingular.Opportunity:
      return t`Add an opportunity`;
    case CoreObjectNameSingular.Note:
      return t`Add a note`;
    case CoreObjectNameSingular.Task:
      return t`Add a task`;
    case CoreObjectNameSingular.Workflow:
      return t`Add a workflow`;
    case CoreObjectNameSingular.Dashboard:
      return t`Add a dashboard`;
  }

  const objectLabelInSentence =
    formatObjectLabelForSentence(objectLabelSingular);

  // Custom objects: no article, so "invoice" never becomes "Add a invoice".
  return t`Add ${objectLabelInSentence}`;
};
