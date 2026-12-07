// One switch for every upstream AI surface (GROWTH_OS_AI_ENABLED, exactly 'true' = on).
//
// Upstream gates its AI features (AI chat, agents, skills, AI settings, AI usage, "Ask AI",
// workspace setup chat, /rest/ai) behind the AI and AI_SETTINGS permission flags. While AI is
// off, those two flags are masked here: no user, API key or application role has them, so the
// front end hides everything that checks them and every guarded resolver refuses with a
// neutral "not available". The MCP endpoint has no permission flag and gets its own guard.
import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PermissionFlagType } from 'twenty-shared/constants';

import { NotFoundError } from 'src/engine/core-modules/graphql/utils/graphql-errors.util';
import { isGrowthOsAiEnabled } from 'src/engine/core-modules/growth-os/growth-os.config';
import { GROWTH_OS_FEATURE_UNAVAILABLE_MESSAGE } from 'src/engine/core-modules/growth-os/growth-os-plan.constants';

export const GROWTH_OS_AI_PERMISSION_FLAGS: readonly PermissionFlagType[] = [
  PermissionFlagType.AI,
  PermissionFlagType.AI_SETTINGS,
];

export const isGrowthOsAiPermissionFlag = (flag: PermissionFlagType | string) =>
  GROWTH_OS_AI_PERMISSION_FLAGS.includes(flag as PermissionFlagType);

// true = this permission flag must count as "not granted" right now.
export const isGrowthOsAiPermissionFlagBlocked = (
  flag: PermissionFlagType | string,
): boolean => isGrowthOsAiPermissionFlag(flag) && !isGrowthOsAiEnabled();

export const maskGrowthOsAiPermissionFlags = <
  T extends Partial<Record<PermissionFlagType, boolean>>,
>(
  flags: T,
): T => {
  if (isGrowthOsAiEnabled()) {
    return flags;
  }

  const masked = { ...flags };

  for (const flag of GROWTH_OS_AI_PERMISSION_FLAGS) {
    if (flag in masked) {
      (masked as Record<string, boolean>)[flag] = false;
    }
  }

  return masked;
};

// Neutral refusal: HTTP 404 on REST routes, NOT_FOUND on GraphQL. Names no plan or upgrade.
export const createGrowthOsAiUnavailableError = (
  contextType: string,
): Error =>
  contextType === 'http'
    ? new NotFoundException(GROWTH_OS_FEATURE_UNAVAILABLE_MESSAGE)
    : new NotFoundError(GROWTH_OS_FEATURE_UNAVAILABLE_MESSAGE);

@Injectable()
export class GrowthOsAiEnabledGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    if (isGrowthOsAiEnabled()) {
      return true;
    }

    throw createGrowthOsAiUnavailableError(context.getType());
  }
}
