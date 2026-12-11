import { i18n } from '@lingui/core';
import { CoreObjectNameSingular } from 'twenty-shared/types';
import { getEmptyStateTitle } from '@/object-record/record-table/empty-state/utils/getEmptyStateTitle';
import { messages as deMessages } from '~/locales/generated/de-DE';
import { messages as enMessages } from '~/locales/generated/en';

describe('getEmptyStateTitle', () => {
  beforeAll(() => {
    i18n.load({ en: enMessages, 'de-DE': deMessages });
    i18n.activate('en');
  });

  afterAll(() => i18n.activate('en'));

  it('should return the correct title for workflow version', () => {
    const title = getEmptyStateTitle(
      CoreObjectNameSingular.WorkflowVersion,
      'Workflow Version',
    );
    expect(title).toBe('No workflow versions yet');
  });

  it('should return the correct title for workflow run', () => {
    const title = getEmptyStateTitle(
      CoreObjectNameSingular.WorkflowRun,
      'Workflow Run',
    );
    expect(title).toBe('No workflow runs yet');
  });

  it('uses an own sentence per standard object in English', () => {
    expect(getEmptyStateTitle('person', 'Person', 'People')).toBe(
      'Add your first person',
    );
    expect(getEmptyStateTitle('company', 'Company', 'Companies')).toBe(
      'Add your first company',
    );
    expect(
      getEmptyStateTitle('opportunity', 'Opportunity', 'Opportunities'),
    ).toBe('Add your first opportunity');
  });

  it('falls back to a sentence without article for custom objects', () => {
    expect(getEmptyStateTitle('project', 'Project', 'Projects')).toBe(
      'No projects yet',
    );
    expect(getEmptyStateTitle('object', 'Object')).toBe('No object yet');
  });

  // rc7 browser check: "Füge dein erstes Person hinzu".
  describe('German (du) with the right article per object', () => {
    beforeAll(() => i18n.activate('de-DE'));
    afterAll(() => i18n.activate('en'));

    it.each([
      ['person', 'Person', 'Personen', 'Füge deine erste Person hinzu'],
      [
        'company',
        'Unternehmen',
        'Unternehmen',
        'Füge dein erstes Unternehmen hinzu',
      ],
      [
        'opportunity',
        'Verkaufschance',
        'Verkaufschancen',
        'Füge deine erste Verkaufschance hinzu',
      ],
      ['note', 'Notiz', 'Notizen', 'Füge deine erste Notiz hinzu'],
      ['task', 'Aufgabe', 'Aufgaben', 'Füge deine erste Aufgabe hinzu'],
      [
        'workflow',
        'Workflow',
        'Workflows',
        'Füge deinen ersten Workflow hinzu',
      ],
      [
        'dashboard',
        'Dashboard',
        'Dashboards',
        'Füge dein erstes Dashboard hinzu',
      ],
      ['project', 'Projekt', 'Projekte', 'Noch keine Projekte'],
    ])('%s -> %s', (nameSingular, labelSingular, labelPlural, expected) => {
      expect(getEmptyStateTitle(nameSingular, labelSingular, labelPlural)).toBe(
        expected,
      );
    });
  });
});
