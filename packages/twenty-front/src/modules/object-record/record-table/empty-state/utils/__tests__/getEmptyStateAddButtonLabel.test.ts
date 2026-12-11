import { i18n } from '@lingui/core';

import { getEmptyStateAddButtonLabel } from '@/object-record/record-table/empty-state/utils/getEmptyStateAddButtonLabel';
import { messages as deMessages } from '~/locales/generated/de-DE';
import { messages as enMessages } from '~/locales/generated/en';

// rc8 browser check: "Add a Company" next to "Add your first company".
describe('getEmptyStateAddButtonLabel', () => {
  beforeAll(() => {
    i18n.load({ en: enMessages, 'de-DE': deMessages });
  });

  afterAll(() => i18n.activate('en'));

  it.each([
    ['person', 'Person', 'Add a person'],
    ['company', 'Company', 'Add a company'],
    ['opportunity', 'Opportunity', 'Add an opportunity'],
    ['task', 'Task', 'Add a task'],
    ['project', 'Project', 'Add project'],
    ['invoice', 'Invoice', 'Add invoice'],
  ])('en: %s -> %s', (nameSingular, label, expected) => {
    i18n.activate('en');
    expect(getEmptyStateAddButtonLabel(nameSingular, label)).toBe(expected);
  });

  it.each([
    ['person', 'Person', 'Person hinzufügen'],
    ['company', 'Unternehmen', 'Unternehmen hinzufügen'],
    ['opportunity', 'Verkaufschance', 'Verkaufschance hinzufügen'],
    ['workflow', 'Workflow', 'Workflow hinzufügen'],
    ['project', 'Projekt', 'Projekt hinzufügen'],
  ])('de: %s -> %s', (nameSingular, label, expected) => {
    i18n.activate('de-DE');
    expect(getEmptyStateAddButtonLabel(nameSingular, label)).toBe(expected);
  });
});
