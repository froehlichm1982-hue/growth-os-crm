import { MockedProvider } from '@apollo/client/testing/react';
import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { renderHook } from '@testing-library/react';
import { Provider as JotaiProvider } from 'jotai';
import { type ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { SettingsPath } from 'twenty-shared/types';
import { SOURCE_LOCALE } from 'twenty-shared/translations';

import { currentUserState } from '@/auth/states/currentUserState';
import { currentUserWorkspaceState } from '@/auth/states/currentUserWorkspaceState';
import { billingState } from '@/client-config/states/billingState';
import { isAiEnabledState } from '@/client-config/states/isAiEnabledState';
import { useNavigationDrawerModes } from '@/navigation/hooks/useNavigationDrawerModes';
import { useSettingsNavigationItems } from '@/settings/hooks/useSettingsNavigationItems';
import { useActionRolePermissionFlagConfig } from '@/settings/roles/role-permissions/permission-flags/hooks/useActionRolePermissionFlagConfig';
import { useSettingsRolePermissionFlagConfig } from '@/settings/roles/role-permissions/permission-flags/hooks/useSettingsRolePermissionFlagConfig';
import { useHasPermissionFlag } from '@/settings/roles/hooks/useHasPermissionFlag';
import { usePermissionFlagMap } from '@/settings/roles/hooks/usePermissionFlagMap';
import { SnackBarComponentInstanceContext } from '@/ui/feedback/snack-bar-manager/contexts/SnackBarComponentInstanceContext';
import { NAVIGATION_DRAWER_TABS } from '@/ui/navigation/states/navigationDrawerTabs';
import {
  jotaiStore,
  resetJotaiStore,
} from '@/ui/utilities/state/jotai/jotaiStore';
import {
  EngineComponentKey,
  OnboardingStatus,
  PermissionFlagType,
} from '~/generated-metadata/graphql';
import {
  filterGrowthOsAiCommandMenuItems,
  filterGrowthOsAiPermissionFlags,
  isGrowthOsAiCommandMenuItem,
  relabelGrowthOsAiCommandMenuItem,
} from '~/growth-os/ai/growthOsAiGate';
import { messages } from '~/locales/generated/en';

i18n.load({ [SOURCE_LOCALE]: messages });
i18n.activate(SOURCE_LOCALE);

jest.mock('@/domain-manager/hooks/useRedirectToWorkspaceDomain', () => ({
  useRedirectToWorkspaceDomain: jest.fn().mockImplementation(() => ({
    redirectToWorkspaceDomain: jest.fn(),
  })),
}));

const Wrapper = ({ children }: { children: ReactNode }) => (
  <MockedProvider>
    <JotaiProvider store={jotaiStore}>
      <MemoryRouter>
        <I18nProvider i18n={i18n}>
          <SnackBarComponentInstanceContext.Provider
            value={{ instanceId: 'test-scope-id' }}
          >
            {children}
          </SnackBarComponentInstanceContext.Provider>
        </I18nProvider>
      </MemoryRouter>
    </JotaiProvider>
  </MockedProvider>
);

// The owner role as a stale or older session could still report it: AI flags included.
const OWNER_FLAGS = [
  PermissionFlagType.WORKSPACE,
  PermissionFlagType.API_KEYS_AND_WEBHOOKS,
  PermissionFlagType.AI,
  PermissionFlagType.AI_SETTINGS,
  PermissionFlagType.WORKFLOWS,
];

const setUp = (isAiEnabled: boolean) => {
  resetJotaiStore();
  jotaiStore.set(currentUserState.atom, {
    id: 'user',
    email: 'owner@example.com',
    supportUserHash: null,
    canAccessFullAdminPanel: false,
    canImpersonate: false,
    onboardingStatus: OnboardingStatus.COMPLETED,
    userVars: {},
    firstName: 'Lena',
    lastName: 'Owner',
    hasPassword: true,
  } as never);
  jotaiStore.set(billingState.atom, {
    isBillingEnabled: false,
    billingUrl: '',
    trialPeriods: [],
    __typename: 'Billing',
  } as never);
  jotaiStore.set(currentUserWorkspaceState.atom, {
    permissionFlags: OWNER_FLAGS,
    objectsPermissions: [],
  } as never);
  jotaiStore.set(isAiEnabledState.atom, isAiEnabled);
};

const render = <T,>(hook: () => T) =>
  renderHook(hook, { wrapper: Wrapper }).result.current;

const COMMANDS = [
  {
    id: 'ask',
    engineComponentKey: EngineComponentKey.ASK_AI,
    conditionalAvailabilityExpression:
      'permissionFlags.AI and not isInSidePanel',
  },
  {
    id: 'chats',
    engineComponentKey: EngineComponentKey.VIEW_PREVIOUS_AI_CHATS,
    conditionalAvailabilityExpression: 'permissionFlags.AI',
  },
  {
    id: 'go-ai',
    engineComponentKey: EngineComponentKey.NAVIGATION,
    conditionalAvailabilityExpression: 'permissionFlags.WORKSPACE',
    payload: { path: '/settings/ai' },
  },
  {
    id: 'go-ai-sub',
    engineComponentKey: EngineComponentKey.NAVIGATION,
    conditionalAvailabilityExpression: null,
    payload: { path: '/settings/ai/agents/x' },
  },
  {
    id: 'go-api',
    engineComponentKey: EngineComponentKey.NAVIGATION,
    conditionalAvailabilityExpression: 'permissionFlags.API_KEYS_AND_WEBHOOKS',
    payload: { path: '/settings/api-webhooks' },
  },
  {
    id: 'go-air',
    engineComponentKey: EngineComponentKey.NAVIGATION,
    conditionalAvailabilityExpression: 'permissionFlags.AIRPORT',
    payload: { path: '/settings/air' },
  },
  {
    id: 'search',
    engineComponentKey: EngineComponentKey.SEARCH_RECORDS_FALLBACK,
    conditionalAvailabilityExpression: null,
  },
];

describe('Growth OS AI gate, GROWTH_OS_AI_ENABLED off (client-config isAiEnabled false)', () => {
  beforeEach(() => setUp(false));

  it('drops AI and AI_SETTINGS from the permission flags, keeps the rest', () => {
    expect(filterGrowthOsAiPermissionFlags(OWNER_FLAGS, false)).toEqual([
      PermissionFlagType.WORKSPACE,
      PermissionFlagType.API_KEYS_AND_WEBHOOKS,
      PermissionFlagType.WORKFLOWS,
    ]);

    const map = render(() => usePermissionFlagMap());

    expect(map[PermissionFlagType.AI]).toBe(false);
    expect(map[PermissionFlagType.AI_SETTINGS]).toBe(false);
    expect(map[PermissionFlagType.API_KEYS_AND_WEBHOOKS]).toBe(true);
  });

  it('route guard: the /settings/ai permission check fails (SettingsProtectedRouteWrapper redirects)', () => {
    expect(
      render(() => useHasPermissionFlag(PermissionFlagType.AI_SETTINGS)),
    ).toBe(false);
    expect(render(() => useHasPermissionFlag(PermissionFlagType.AI))).toBe(
      false,
    );
    expect(
      render(() => useHasPermissionFlag(PermissionFlagType.WORKSPACE)),
    ).toBe(true);
  });

  it('sidebar: no AI mode in the mode switcher', () => {
    const modes = render(() => useNavigationDrawerModes());

    expect(modes.map((mode) => mode.mode)).not.toContain(
      NAVIGATION_DRAWER_TABS.AI_CHAT_HISTORY,
    );
    expect(modes.map((mode) => mode.label)).not.toContain('AI');
  });

  it('settings nav: AI entry hidden, "APIs & Webhooks" (no MCP), translatable Plan & Billing', () => {
    const items = render(() => useSettingsNavigationItems()).flatMap(
      (section) => section.items,
    );
    const aiItem = items.find((item) => item.path === SettingsPath.AI);
    const apiItem = items.find(
      (item) => item.path === SettingsPath.ApiWebhooks,
    );

    expect(aiItem?.isHidden).toBe(true);
    expect(apiItem?.isHidden).toBe(false);
    expect(apiItem?.label).toBe('APIs & Webhooks');
    expect(
      items
        .filter((item) => !item.isHidden)
        .map((item) => item.label)
        .join(' '),
    ).not.toMatch(/\bAI\b|MCP/);
    expect(
      items.find((item) => item.path === SettingsPath.Billing)?.label,
    ).toBe('Plan & Billing');
  });

  it('command menu and list header: Ask AI, previous AI chats and "Go to AI settings" are removed', () => {
    expect(
      filterGrowthOsAiCommandMenuItems(COMMANDS, false).map((item) => item.id),
    ).toEqual(['go-api', 'go-air', 'search']);
    expect(isGrowthOsAiCommandMenuItem(COMMANDS[0])).toBe(true);
    expect(isGrowthOsAiCommandMenuItem(COMMANDS[4])).toBe(false);
  });

  it('command menu: "Go to MCP & APIs Settings" reads as APIs & Webhooks', () => {
    const item = {
      ...COMMANDS[4],
      label: 'Go to MCP & APIs Settings',
      shortLabel: 'MCP & APIs',
    };

    expect(relabelGrowthOsAiCommandMenuItem(item, false)).toMatchObject({
      label: 'Go to APIs & Webhooks settings',
      shortLabel: 'APIs & Webhooks',
    });
    expect(relabelGrowthOsAiCommandMenuItem(item, true)).toBe(item);
    expect(
      relabelGrowthOsAiCommandMenuItem(
        { ...COMMANDS[6], label: 'Search' },
        false,
      ).label,
    ).toBe('Search');
  });

  it('role editor: no AI permission toggles', () => {
    const settings = render(() => useSettingsRolePermissionFlagConfig({}));
    const actions = render(() => useActionRolePermissionFlagConfig({}));

    expect(settings.map((permission) => permission.key)).not.toContain(
      PermissionFlagType.AI_SETTINGS,
    );
    expect(actions.map((permission) => permission.key)).not.toContain(
      PermissionFlagType.AI,
    );
    expect(settings.map((permission) => permission.key)).toContain(
      PermissionFlagType.API_KEYS_AND_WEBHOOKS,
    );
  });
});

describe('Growth OS AI gate, GROWTH_OS_AI_ENABLED=true: upstream behaviour', () => {
  beforeEach(() => setUp(true));

  it('AI flags, AI mode, AI settings entry, MCP label and AI commands are back', () => {
    expect(filterGrowthOsAiPermissionFlags(OWNER_FLAGS, true)).toEqual(
      OWNER_FLAGS,
    );
    expect(
      render(() => useHasPermissionFlag(PermissionFlagType.AI_SETTINGS)),
    ).toBe(true);
    expect(
      render(() => useNavigationDrawerModes()).map((mode) => mode.mode),
    ).toContain(NAVIGATION_DRAWER_TABS.AI_CHAT_HISTORY);

    const items = render(() => useSettingsNavigationItems()).flatMap(
      (section) => section.items,
    );

    expect(items.find((item) => item.path === SettingsPath.AI)?.isHidden).toBe(
      false,
    );
    expect(
      items.find((item) => item.path === SettingsPath.ApiWebhooks)?.label,
    ).toBe('MCP & APIs');
    expect(filterGrowthOsAiCommandMenuItems(COMMANDS, true)).toHaveLength(
      COMMANDS.length,
    );
    expect(
      render(() => useSettingsRolePermissionFlagConfig({})).map(
        (permission) => permission.key,
      ),
    ).toContain(PermissionFlagType.AI_SETTINGS);
  });
});
