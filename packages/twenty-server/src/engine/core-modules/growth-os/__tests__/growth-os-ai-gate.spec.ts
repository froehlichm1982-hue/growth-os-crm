import { NotFoundException } from '@nestjs/common';

import { PermissionFlagType } from 'twenty-shared/constants';
import { ApiPath } from 'twenty-shared/types';
import { WorkspaceActivationStatus } from 'twenty-shared/workspace';

import { NotFoundError } from 'src/engine/core-modules/graphql/utils/graphql-errors.util';
import {
  GrowthOsAiEnabledGuard,
  isGrowthOsAiPermissionFlagBlocked,
  maskGrowthOsAiPermissionFlags,
} from 'src/engine/core-modules/growth-os/growth-os-ai-gate.util';
import {
  getGrowthOsServerAdminBootstrapEmails,
  isGrowthOsAiEnabled,
  isGrowthOsServerAdminBootstrapEmail,
} from 'src/engine/core-modules/growth-os/growth-os.config';
import { SignInUpService } from 'src/engine/core-modules/auth/services/sign-in-up.service';
import { buildApiCatalog } from 'src/engine/core-modules/well-known/utils/build-api-catalog.util';
import { SettingsPermissionGuard } from 'src/engine/guards/settings-permission.guard';
import { PermissionsService } from 'src/engine/metadata-modules/permissions/permissions.service';

// Upstream AI (chat, agents, skills, AI settings, Ask AI, setup chat, /rest/ai, MCP, workflow AI
// step) stays hidden and refused unless GROWTH_OS_AI_ENABLED is exactly 'true'.
const withEnv = (key: string, value: string | undefined) => {
  const saved = process.env[key];

  beforeEach(() => {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  });
  afterEach(() => {
    if (saved === undefined) delete process.env[key];
    else process.env[key] = saved;
  });
};

// A role that may do everything (workspace owner / admin role).
const ownerRole = {
  id: 'role-owner',
  canUpdateAllSettings: true,
  canAccessAllTools: true,
  rolePermissionFlags: [],
};

const makePermissionsService = () =>
  new PermissionsService(
    {
      getRolesByUserWorkspaces: jest
        .fn()
        .mockResolvedValue(new Map([['uw-1', [ownerRole]]])),
    } as never,
    {
      getOrRecompute: jest.fn().mockResolvedValue({ rolesPermissions: {} }),
    } as never,
    {
      getRoleIdForApiKeyId: jest.fn().mockResolvedValue('role-owner'),
    } as never,
    { findOne: jest.fn().mockResolvedValue(ownerRole) } as never,
    { findOne: jest.fn() } as never,
  );

const gqlContext = (
  permissionsService: PermissionsService,
  activationStatus = WorkspaceActivationStatus.ACTIVE,
) => {
  const req = {
    workspace: { id: 'ws-1', activationStatus },
    userWorkspaceId: 'uw-1',
  };

  return {
    getType: () => 'graphql',
    getArgs: () => [{}, {}, { req }, {}],
    getArgByIndex: (index: number) => [{}, {}, { req }, {}][index],
    getClass: () => Object,
    getHandler: () => () => undefined,
    switchToHttp: () => ({ getRequest: () => req }),
    switchToRpc: () => ({}),
    switchToWs: () => ({}),
    permissionsService,
  } as never;
};

const runSettingsGuard = (
  flag: PermissionFlagType,
  activationStatus?: WorkspaceActivationStatus,
) => {
  const permissionsService = makePermissionsService();
  const Guard = SettingsPermissionGuard(flag);
  const guard = new Guard(permissionsService);

  return guard.canActivate(gqlContext(permissionsService, activationStatus));
};

describe.each([
  ['unset', undefined],
  ['false', 'false'],
  ['TRUE (not exactly true)', 'TRUE'],
  ['1', '1'],
])('GROWTH_OS_AI_ENABLED %s: AI off', (_label, value) => {
  withEnv('GROWTH_OS_AI_ENABLED', value);

  it('the switch reads off', () => {
    expect(isGrowthOsAiEnabled()).toBe(false);
    expect(isGrowthOsAiPermissionFlagBlocked(PermissionFlagType.AI)).toBe(true);
    expect(
      isGrowthOsAiPermissionFlagBlocked(PermissionFlagType.AI_SETTINGS),
    ).toBe(true);
    expect(
      isGrowthOsAiPermissionFlagBlocked(
        PermissionFlagType.API_KEYS_AND_WEBHOOKS,
      ),
    ).toBe(false);
  });

  it('masks AI and AI_SETTINGS, keeps every other flag', () => {
    expect(
      maskGrowthOsAiPermissionFlags({
        [PermissionFlagType.AI]: true,
        [PermissionFlagType.AI_SETTINGS]: true,
        [PermissionFlagType.API_KEYS_AND_WEBHOOKS]: true,
        [PermissionFlagType.WORKSPACE]: true,
      }),
    ).toEqual({
      [PermissionFlagType.AI]: false,
      [PermissionFlagType.AI_SETTINGS]: false,
      [PermissionFlagType.API_KEYS_AND_WEBHOOKS]: true,
      [PermissionFlagType.WORKSPACE]: true,
    });
  });

  it('the workspace owner gets no AI permission flags (front end hides sidebar AI mode, settings AI, Ask AI, AI commands, AI route)', async () => {
    const { permissionFlags } =
      await makePermissionsService().getUserWorkspacePermissions({
        userWorkspaceId: 'uw-1',
        workspaceId: 'ws-1',
      });

    expect(permissionFlags[PermissionFlagType.AI]).toBe(false);
    expect(permissionFlags[PermissionFlagType.AI_SETTINGS]).toBe(false);
    expect(permissionFlags[PermissionFlagType.API_KEYS_AND_WEBHOOKS]).toBe(
      true,
    );
    expect(permissionFlags[PermissionFlagType.WORKSPACE]).toBe(true);
  });

  it('permission checks for users, API keys and roles refuse AI', async () => {
    const service = makePermissionsService();

    for (const setting of [
      PermissionFlagType.AI,
      PermissionFlagType.AI_SETTINGS,
    ]) {
      await expect(
        service.userHasWorkspaceSettingPermission({
          userWorkspaceId: 'uw-1',
          workspaceId: 'ws-1',
          setting,
        }),
      ).resolves.toBe(false);
      await expect(
        service.userHasWorkspaceSettingPermission({
          apiKeyId: 'key-1',
          workspaceId: 'ws-1',
          setting,
        }),
      ).resolves.toBe(false);
      expect(service.checkRolePermissions(ownerRole as never, setting)).toBe(
        false,
      );
      await expect(
        service.checkRolesPermissions(
          { shouldBypassPermissionChecks: true },
          'ws-1',
          setting,
        ),
      ).resolves.toBe(false);
      await expect(
        service.hasToolPermission(
          { shouldBypassPermissionChecks: true },
          'ws-1',
          setting,
        ),
      ).resolves.toBe(false);
    }
    await expect(
      service.userHasWorkspaceSettingPermission({
        userWorkspaceId: 'uw-1',
        workspaceId: 'ws-1',
        setting: PermissionFlagType.API_KEYS_AND_WEBHOOKS,
      }),
    ).resolves.toBe(true);
  });

  it('AI resolvers (SettingsPermissionGuard AI / AI_SETTINGS) answer a neutral NOT_FOUND, also during workspace creation', async () => {
    for (const flag of [
      PermissionFlagType.AI,
      PermissionFlagType.AI_SETTINGS,
    ]) {
      await expect(runSettingsGuard(flag)).rejects.toThrow(NotFoundError);
      await expect(runSettingsGuard(flag)).rejects.toThrow(
        'This feature is not available.',
      );
      await expect(
        runSettingsGuard(flag, WorkspaceActivationStatus.PENDING_CREATION),
      ).rejects.toThrow(NotFoundError);
    }
    await expect(
      runSettingsGuard(PermissionFlagType.API_KEYS_AND_WEBHOOKS),
    ).resolves.toBe(true);
  });

  it('MCP and the MCP server card answer HTTP 404', () => {
    const guard = new GrowthOsAiEnabledGuard();

    expect(() => guard.canActivate({ getType: () => 'http' } as never)).toThrow(
      NotFoundException,
    );
    expect(() =>
      guard.canActivate({ getType: () => 'graphql' } as never),
    ).toThrow(NotFoundError);
  });

  it('the public API catalog lists no MCP entry', () => {
    const catalog = buildApiCatalog('https://x.test', {
      includeMcp: isGrowthOsAiEnabled(),
    });

    expect(JSON.stringify(catalog)).not.toMatch(/mcp/i);
    expect(catalog.linkset.map((entry) => entry.anchor)).toContain(
      `https://x.test/${ApiPath.Rest}`,
    );
  });
});

describe('GROWTH_OS_AI_ENABLED=true: upstream AI behaviour', () => {
  withEnv('GROWTH_OS_AI_ENABLED', 'true');

  it('flags are not masked; permission checks and guards follow the role again', async () => {
    expect(isGrowthOsAiEnabled()).toBe(true);
    expect(
      maskGrowthOsAiPermissionFlags({ [PermissionFlagType.AI]: true }),
    ).toEqual({ [PermissionFlagType.AI]: true });

    const { permissionFlags } =
      await makePermissionsService().getUserWorkspacePermissions({
        userWorkspaceId: 'uw-1',
        workspaceId: 'ws-1',
      });

    expect(permissionFlags[PermissionFlagType.AI]).toBe(true);
    expect(permissionFlags[PermissionFlagType.AI_SETTINGS]).toBe(true);
    await expect(runSettingsGuard(PermissionFlagType.AI)).resolves.toBe(true);
    await expect(
      runSettingsGuard(PermissionFlagType.AI_SETTINGS),
    ).resolves.toBe(true);
    expect(
      new GrowthOsAiEnabledGuard().canActivate({
        getType: () => 'http',
      } as never),
    ).toBe(true);
    expect(
      JSON.stringify(
        buildApiCatalog('https://x.test', {
          includeMcp: isGrowthOsAiEnabled(),
        }),
      ),
    ).toMatch(/mcp/);
  });
});

describe('server admin on sign-up (upstream: the first user becomes instance admin)', () => {
  const makeSignInUp = (adminCount: number) => {
    const service = Object.create(SignInUpService.prototype) as SignInUpService;

    (service as unknown as { userRepository: unknown }).userRepository = {
      count: jest.fn().mockResolvedValue(adminCount),
    };

    return (email: string) =>
      (
        service as unknown as {
          shouldGrantServerAdminOnSignUp: (e: string) => Promise<boolean>;
        }
      ).shouldGrantServerAdminOnSignUp(email);
  };

  describe('GROWTH_OS_SERVER_ADMIN_EMAILS unset (default)', () => {
    withEnv('GROWTH_OS_SERVER_ADMIN_EMAILS', undefined);

    it('nobody becomes server admin, not even the first customer on a fresh instance', async () => {
      expect(getGrowthOsServerAdminBootstrapEmails()).toEqual([]);
      await expect(makeSignInUp(0)('first.customer@example.com')).resolves.toBe(
        false,
      );
    });
  });

  describe('GROWTH_OS_SERVER_ADMIN_EMAILS set', () => {
    withEnv(
      'GROWTH_OS_SERVER_ADMIN_EMAILS',
      ' Ops@ScalePoint.example , second@x.test ',
    );

    it('only a listed address, only while no server admin exists', async () => {
      expect(
        isGrowthOsServerAdminBootstrapEmail('ops@scalepoint.example'),
      ).toBe(true);
      expect(isGrowthOsServerAdminBootstrapEmail('someone@else.test')).toBe(
        false,
      );
      await expect(makeSignInUp(0)('OPS@scalepoint.example')).resolves.toBe(
        true,
      );
      await expect(makeSignInUp(0)('customer@example.com')).resolves.toBe(
        false,
      );
      await expect(makeSignInUp(1)('ops@scalepoint.example')).resolves.toBe(
        false,
      );
    });
  });
});
