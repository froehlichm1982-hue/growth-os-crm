import { t } from '@lingui/core/macro';
import { AppBasePath, AppPath, SettingsPath } from 'twenty-shared/types';
import { GROWTH_OS_PRODUCT_NAME } from '~/growth-os/brand';

enum SettingsPathPrefixes {
  // Growth OS: the Emails/Calendars sub-pages come before Accounts so their
  // tab title matches their own nav label, not the parent "Accounts".
  AccountsEmails = `${AppBasePath.Settings}/${SettingsPath.AccountsEmails}`,
  AccountsCalendars = `${AppBasePath.Settings}/${SettingsPath.AccountsCalendars}`,
  Accounts = `${AppBasePath.Settings}/${SettingsPath.Accounts}`,
  Billing = `${AppBasePath.Settings}/${SettingsPath.Billing}`,
  Experience = `${AppBasePath.Settings}/${SettingsPath.Experience}`,
  Profile = `${AppBasePath.Settings}/${SettingsPath.ProfilePage}`,
  Objects = `${AppBasePath.Settings}/${SettingsPath.Objects}`,
  Members = `${AppBasePath.Settings}/${SettingsPath.WorkspaceMembersPage}`,
  ApiWebhooks = `${AppBasePath.Settings}/${SettingsPath.ApiWebhooks}`,
  LogicFunctions = `${AppBasePath.Settings}/${SettingsPath.LogicFunctions}`,
  Integration = `${AppBasePath.Settings}/${SettingsPath.Integrations}`,
  General = `${AppBasePath.Settings}/${SettingsPath.General}`,
  Community = `${AppBasePath.Settings}/${SettingsPath.Community}`,
  Layout = `${AppBasePath.Settings}/${SettingsPath.Layout}`,
  Applications = `${AppBasePath.Settings}/${SettingsPath.Applications}`,
  Communications = `${AppBasePath.Settings}/${SettingsPath.WorkspaceCommunications}`,
}

const getPathnameOrPrefix = (pathname: string) => {
  for (const prefix of Object.values(SettingsPathPrefixes)) {
    if (pathname.startsWith(prefix)) {
      return prefix;
    }
  }
  return pathname;
};

// Growth OS: tab titles repeat the settings nav label ("Plan & Billing",
// "Accounts", "Apps", ...) so tab, nav and page heading agree.
// Growth OS: without AI (GROWTH_OS_AI_ENABLED off) the APIs page has no MCP and is titled "APIs & Webhooks".
export const getPageTitleFromPath = (
  pathname: string,
  { isAiEnabled = false }: { isAiEnabled?: boolean } = {},
): string => {
  const pathnameOrPrefix = getPathnameOrPrefix(pathname);
  switch (pathnameOrPrefix) {
    case AppPath.Verify:
      return t`Verify`;
    case AppPath.SignInUp:
      return t`Sign in or Create an account`;
    case AppPath.Invite:
      return t`Invite`;
    case AppPath.WorkspaceActivation:
      return t`Create Workspace`;
    case AppPath.CreateProfile:
      return t`Create Profile`;
    case SettingsPathPrefixes.Experience:
      return t`Experience - Settings`;
    case SettingsPathPrefixes.AccountsEmails:
      return t`Emails - Settings`;
    case SettingsPathPrefixes.AccountsCalendars:
      return t`Calendars - Settings`;
    case SettingsPathPrefixes.Accounts:
      return t`Accounts - Settings`;
    case SettingsPathPrefixes.Billing:
      return t`Plan & Billing - Settings`;
    case SettingsPathPrefixes.Profile:
      return t`Profile - Settings`;
    case SettingsPathPrefixes.Members:
      return t`Members - Settings`;
    case SettingsPathPrefixes.Objects:
      return t`Data model - Settings`;
    case SettingsPathPrefixes.ApiWebhooks:
      return isAiEnabled
        ? t`MCP & APIs - Settings`
        : t`APIs & Webhooks - Settings`;
    case SettingsPathPrefixes.LogicFunctions:
      return t`Functions - Settings`;
    case SettingsPathPrefixes.Integration:
      return t`Integrations - Settings`;
    case SettingsPathPrefixes.General:
      return t`General - Settings`;
    case SettingsPathPrefixes.Community:
      return t`Community - Settings`;
    case SettingsPathPrefixes.Layout:
      return t`Layout - Settings`;
    case SettingsPathPrefixes.Applications:
      return t`Apps - Settings`;
    case SettingsPathPrefixes.Communications:
      return t`Communication - Settings`;
    default:
      return GROWTH_OS_PRODUCT_NAME;
  }
};
