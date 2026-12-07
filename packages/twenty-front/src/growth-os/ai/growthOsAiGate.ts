// Growth OS: AI stays hidden until it is offered (GROWTH_OS_AI_ENABLED on the server, sent to the
// front end as client-config isAiEnabled). The server already withholds the AI and AI_SETTINGS
// permission flags while AI is off; these helpers apply the same rule in the UI, so a cached
// session or a command that upstream gates by another flag never shows AI either.
import { t } from '@lingui/core/macro';
import { SettingsPath } from 'twenty-shared/types';
import { getSettingsPath } from 'twenty-shared/utils';

import {
  EngineComponentKey,
  PermissionFlagType,
} from '~/generated-metadata/graphql';

export const GROWTH_OS_AI_PERMISSION_FLAGS: readonly PermissionFlagType[] = [
  PermissionFlagType.AI,
  PermissionFlagType.AI_SETTINGS,
];

const AI_ENGINE_COMPONENT_KEYS: readonly EngineComponentKey[] = [
  EngineComponentKey.ASK_AI,
  EngineComponentKey.VIEW_PREVIOUS_AI_CHATS,
];

const AI_SETTINGS_PATH = getSettingsPath(SettingsPath.AI);
// The standard command still points at the legacy /settings/api-webhooks redirect.
const API_WEBHOOKS_SETTINGS_PATHS = [
  getSettingsPath(SettingsPath.ApiWebhooks),
  '/settings/api-webhooks',
];

export const isGrowthOsAiPermissionFlag = (flag: string) =>
  GROWTH_OS_AI_PERMISSION_FLAGS.includes(flag as PermissionFlagType);

export const filterGrowthOsAiPermissionFlags = <T extends string>(
  flags: readonly T[] | null | undefined,
  isAiEnabled: boolean,
): T[] =>
  isAiEnabled
    ? [...(flags ?? [])]
    : (flags ?? []).filter((flag) => !isGrowthOsAiPermissionFlag(flag));

type CommandMenuItemLike = {
  engineComponentKey?: EngineComponentKey | string | null;
  conditionalAvailabilityExpression?: string | null;
  payload?: { path?: string | null } | Record<string, unknown> | null;
};

// An AI command: Ask AI, previous AI chats, "Go to AI settings", or anything gated by an AI flag.
export const isGrowthOsAiCommandMenuItem = (item: CommandMenuItemLike) => {
  if (
    AI_ENGINE_COMPONENT_KEYS.includes(
      item.engineComponentKey as EngineComponentKey,
    )
  ) {
    return true;
  }

  const path = (item.payload as { path?: unknown } | null | undefined)?.path;

  if (
    typeof path === 'string' &&
    (path === AI_SETTINGS_PATH || path.startsWith(`${AI_SETTINGS_PATH}/`))
  ) {
    return true;
  }

  return /permissionFlags\.(AI|AI_SETTINGS)\b/.test(
    item.conditionalAvailabilityExpression ?? '',
  );
};

export const filterGrowthOsAiCommandMenuItems = <T extends CommandMenuItemLike>(
  items: readonly T[],
  isAiEnabled: boolean,
): T[] =>
  isAiEnabled
    ? [...items]
    : items.filter((item) => !isGrowthOsAiCommandMenuItem(item));

// Without AI there is no MCP tab, so "Go to MCP & APIs Settings" (a server-side standard
// command label) reads as the page it opens instead.
export const relabelGrowthOsAiCommandMenuItem = <
  T extends CommandMenuItemLike & {
    label?: string | null;
    shortLabel?: string | null;
  },
>(
  item: T,
  isAiEnabled: boolean,
): T => {
  const path = (item.payload as { path?: unknown } | null | undefined)?.path;

  if (isAiEnabled || !API_WEBHOOKS_SETTINGS_PATHS.includes(path as string)) {
    return item;
  }

  return {
    ...item,
    label: t`Go to APIs & Webhooks settings`,
    shortLabel: t`APIs & Webhooks`,
  };
};
