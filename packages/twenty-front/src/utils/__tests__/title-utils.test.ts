import { i18n } from '@lingui/core';
import { messages as enMessages } from '~/locales/generated/en';
import { getPageTitleFromPath } from '~/utils/title-utils';

i18n.load('en', enMessages);
i18n.activate('en');

describe('title-utils', () => {
  it('should return the correct title for a given path', () => {
    expect(getPageTitleFromPath('/verify')).toBe('Verify');
    expect(getPageTitleFromPath('/welcome')).toBe(
      'Sign in or Create an account',
    );
    expect(getPageTitleFromPath('/invite/:workspaceInviteHash')).toBe('Invite');
    expect(getPageTitleFromPath('/workspace-activation')).toBe(
      'Create Workspace',
    );
    expect(getPageTitleFromPath('/create/profile')).toBe('Create Profile');
    expect(getPageTitleFromPath('/settings/objects/opportunities')).toBe(
      'Data model - Settings',
    );
    expect(getPageTitleFromPath('/settings/profile')).toBe(
      'Profile - Settings',
    );
    expect(getPageTitleFromPath('/settings/experience')).toBe(
      'Experience - Settings',
    );
    expect(getPageTitleFromPath('/settings/accounts')).toBe(
      'Account - Settings',
    );
    expect(getPageTitleFromPath('/settings/accounts/new')).toBe(
      'Account - Settings',
    );
    expect(getPageTitleFromPath('/settings/accounts/calendars')).toBe(
      'Account - Settings',
    );
    expect(
      getPageTitleFromPath('/settings/accounts/calendars/:accountUuid'),
    ).toBe('Account - Settings');
    expect(getPageTitleFromPath('/settings/accounts/emails')).toBe(
      'Account - Settings',
    );
    expect(getPageTitleFromPath('/settings/accounts/emails/:accountUuid')).toBe(
      'Account - Settings',
    );
    expect(getPageTitleFromPath('/settings/billing/plans')).toBe(
      'Billing - Settings',
    );
    expect(getPageTitleFromPath('/settings/members')).toBe(
      'Members - Settings',
    );
    expect(getPageTitleFromPath('/settings/general')).toBe(
      'General - Settings',
    );
    expect(getPageTitleFromPath('/')).toBe('Growth OS CRM');
    expect(getPageTitleFromPath('/random')).toBe('Growth OS CRM');
  });
});

describe('Growth OS: APIs page title follows GROWTH_OS_AI_ENABLED', () => {
  it('reads "APIs & Webhooks" without AI (default) and "MCP & APIs" with AI', () => {
    expect(getPageTitleFromPath('/settings/mcp-apis')).toBe(
      'APIs & Webhooks - Settings',
    );
    expect(
      getPageTitleFromPath('/settings/mcp-apis/apis/new', {
        isAiEnabled: false,
      }),
    ).toBe('APIs & Webhooks - Settings');
    expect(
      getPageTitleFromPath('/settings/mcp-apis', { isAiEnabled: true }),
    ).toBe('MCP & APIs - Settings');
  });
});
