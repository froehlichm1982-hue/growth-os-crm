import { CoreObjectNameSingular } from 'twenty-shared/types';
import { t } from '@lingui/core/macro';

export const getEmptyStateSubTitle = (
  objectNameSingular: string,
  objectLabel: string,
) => {
  if (objectNameSingular === CoreObjectNameSingular.WorkflowVersion) {
    return t`Create a workflow and return here to view its versions`;
  }

  if (objectNameSingular === CoreObjectNameSingular.WorkflowRun) {
    return t`Run a workflow and return here to view its executions`;
  }

  // Growth OS: own sentences for gendered languages (der Workflow, das Dashboard).
  if (objectNameSingular === CoreObjectNameSingular.Workflow) {
    return t`Use our API or add your first workflow manually`;
  }

  if (objectNameSingular === CoreObjectNameSingular.Dashboard) {
    return t`Use our API or add your first dashboard manually`;
  }

  return t`Use our API or add your first ${objectLabel} manually`;
};
