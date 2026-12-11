import { CoreObjectNameSingular } from 'twenty-shared/types';
import { t } from '@lingui/core/macro';

import { formatObjectLabelForSentence } from '@/object-record/record-table/empty-state/utils/formatObjectLabelForSentence';

// Growth OS: standard objects get their own sentence so languages with
// grammatical gender read right ("Füge deine erste Person hinzu", "dein erstes
// Unternehmen"). Custom objects fall back to a sentence that needs no article.
export const getEmptyStateTitle = (
  objectNameSingular: string,
  objectLabel: string,
  objectLabelPlural?: string,
) => {
  switch (objectNameSingular) {
    case CoreObjectNameSingular.WorkflowVersion:
      return t`No workflow versions yet`;
    case CoreObjectNameSingular.WorkflowRun:
      return t`No workflow runs yet`;
    case CoreObjectNameSingular.Person:
      return t`Add your first person`;
    case CoreObjectNameSingular.Company:
      return t`Add your first company`;
    case CoreObjectNameSingular.Opportunity:
      return t`Add your first opportunity`;
    case CoreObjectNameSingular.Note:
      return t`Add your first note`;
    case CoreObjectNameSingular.Task:
      return t`Add your first task`;
    case CoreObjectNameSingular.Workflow:
      return t`Add your first workflow`;
    case CoreObjectNameSingular.Dashboard:
      return t`Add your first dashboard`;
  }

  const objectLabelInSentence = formatObjectLabelForSentence(
    objectLabelPlural ?? objectLabel,
  );

  return t`No ${objectLabelInSentence} yet`;
};
