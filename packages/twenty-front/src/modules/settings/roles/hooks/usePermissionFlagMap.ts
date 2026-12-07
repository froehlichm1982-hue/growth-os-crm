import { currentUserWorkspaceState } from '@/auth/states/currentUserWorkspaceState';
import { PermissionFlagType } from '~/generated-metadata/graphql';
import { buildRecordFromKeysWithSameValue } from '~/utils/array/buildRecordFromKeysWithSameValue';
import { useAtomStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomStateValue';
import { filterGrowthOsAiPermissionFlags } from '~/growth-os/ai/growthOsAiGate';
import { useIsAiEnabled } from '~/growth-os/ai/useIsAiEnabled';

export const usePermissionFlagMap = (): Record<PermissionFlagType, boolean> => {
  const currentUserWorkspace = useAtomStateValue(currentUserWorkspaceState);
  const isAiEnabled = useIsAiEnabled();

  const currentUserWorkspaceSettingsPermissions =
    currentUserWorkspace?.permissionFlags;

  const initialPermissions = buildRecordFromKeysWithSameValue(
    Object.values(PermissionFlagType),
    false,
  );

  if (!currentUserWorkspaceSettingsPermissions) {
    return initialPermissions;
  }

  return filterGrowthOsAiPermissionFlags(
    currentUserWorkspaceSettingsPermissions,
    isAiEnabled,
  ).reduce((acc, permission) => {
    acc[permission] = true;
    return acc;
  }, initialPermissions);
};
