import { i18n } from '@lingui/core';
import { messages as deMessages } from '~/locales/generated/de-DE';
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
      'Accounts - Settings',
    );
    expect(getPageTitleFromPath('/settings/accounts/new')).toBe(
      'Accounts - Settings',
    );
    expect(getPageTitleFromPath('/settings/accounts/calendars')).toBe(
      'Calendars - Settings',
    );
    expect(
      getPageTitleFromPath('/settings/accounts/calendars/:accountUuid'),
    ).toBe('Calendars - Settings');
    expect(getPageTitleFromPath('/settings/accounts/emails')).toBe(
      'Emails - Settings',
    );
    expect(getPageTitleFromPath('/settings/accounts/emails/:accountUuid')).toBe(
      'Emails - Settings',
    );
    expect(getPageTitleFromPath('/settings/billing')).toBe(
      'Plan & Billing - Settings',
    );
    expect(getPageTitleFromPath('/settings/billing/plans')).toBe(
      'Plan & Billing - Settings',
    );
    expect(getPageTitleFromPath('/settings/layout')).toBe('Layout - Settings');
    expect(getPageTitleFromPath('/settings/applications')).toBe(
      'Apps - Settings',
    );
    expect(getPageTitleFromPath('/settings/communications')).toBe(
      'Communication - Settings',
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

// rc7: the tab title repeats the settings nav label in German too.
describe('Growth OS: German settings tab titles match the nav labels', () => {
  beforeAll(() => {
    i18n.load('de-DE', deMessages);
    i18n.activate('de-DE');
  });

  afterAll(() => i18n.activate('en'));

  it.each([
    ['/settings/billing', 'Tarif & Abrechnung - Einstellungen'],
    ['/settings/accounts', 'Konten - Einstellungen'],
    ['/settings/accounts/emails', 'E-Mails - Einstellungen'],
    ['/settings/accounts/calendars', 'Kalender - Einstellungen'],
    ['/settings/profile', 'Profil - Einstellungen'],
    ['/settings/layout', 'Layout - Einstellungen'],
    ['/settings/applications', 'Apps - Einstellungen'],
    ['/settings/communications', 'Kommunikation - Einstellungen'],
    ['/settings/members', 'Mitglieder - Einstellungen'],
    ['/settings/mcp-apis', 'APIs & Webhooks - Einstellungen'],
  ])('%s -> %s', (path, title) => {
    expect(getPageTitleFromPath(path)).toBe(title);
  });
});

// rc7 browser check: the tab title of every settings page listed here equals
// "<nav label> - Settings", so tab and sidebar can't drift apart again.
describe('Growth OS: settings tab titles repeat the nav label', () => {
  it.each([
    ['/settings/profile', 'Profile'],
    ['/settings/accounts', 'Accounts'],
    ['/settings/accounts/emails', 'Emails'],
    ['/settings/accounts/calendars', 'Calendars'],
    ['/settings/members', 'Members'],
  ])('%s -> "%s - Settings"', (path, navLabel) => {
    expect(getPageTitleFromPath(path)).toBe(`${navLabel} - Settings`);
  });
});
