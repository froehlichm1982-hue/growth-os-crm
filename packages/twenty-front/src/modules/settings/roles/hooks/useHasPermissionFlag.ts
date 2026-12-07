import { currentUserWorkspaceState } from '@/auth/states/currentUserWorkspaceState';
import {
  WorkspaceActivationStatus,
  PermissionFlagType,
} from '~/generated-metadata/graphql';
import { currentWorkspaceState } from '@/auth/states/currentWorkspaceState';
import { useAtomStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomStateValue';
import { isGrowthOsAiPermissionFlag } from '~/growth-os/ai/growthOsAiGate';
import { useIsAiEnabled } from '~/growth-os/ai/useIsAiEnabled';

export const useHasPermissionFlag = (
  permissionFlagKey?: PermissionFlagType,
) => {
  const currentWorkspace = useAtomStateValue(currentWorkspaceState);
  const currentUserWorkspace = useAtomStateValue(currentUserWorkspaceState);
  const isAiEnabled = useIsAiEnabled();

  if (!permissionFlagKey) {
    return true;
  }

  // Growth OS: no AI permission while GROWTH_OS_AI_ENABLED is off.
  if (!isAiEnabled && isGrowthOsAiPermissionFlag(permissionFlagKey)) {
    return false;
  }

  if (
    permissionFlagKey === PermissionFlagType.WORKSPACE &&
    currentWorkspace?.activationStatus ===
      WorkspaceActivationStatus.PENDING_CREATION
  ) {
    return true;
  }

  const userFlags = currentUserWorkspace?.permissionFlags ?? [];
  return userFlags.includes(permissionFlagKey);
};
