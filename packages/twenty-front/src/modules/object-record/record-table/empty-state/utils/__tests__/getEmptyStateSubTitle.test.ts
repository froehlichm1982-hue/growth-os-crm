import { i18n } from '@lingui/core';
import { CoreObjectNameSingular } from 'twenty-shared/types';
import { messages as deMessages } from '~/locales/generated/de-DE';
import { messages as enMessages } from '~/locales/generated/en';
import { getEmptyStateSubTitle } from '@/object-record/record-table/empty-state/utils/getEmptyStateSubTitle';

describe('getEmptyStateSubTitle', () => {
  beforeAll(() => {
    i18n.load({ en: enMessages, 'de-DE': deMessages });
    i18n.activate('en');
  });

  it('should return the correct sub title for workflow version', () => {
    const subTitle = getEmptyStateSubTitle(
      CoreObjectNameSingular.WorkflowVersion,
      'Workflow Version',
    );
    expect(subTitle).toBe(
      'Create a workflow and return here to view its versions',
    );
  });

  it('should return the correct sub title for workflow run', () => {
    const subTitle = getEmptyStateSubTitle(
      CoreObjectNameSingular.WorkflowRun,
      'Workflow Run',
    );
    expect(subTitle).toBe(
      'Run a workflow and return here to view its executions',
    );
  });

  it('should return the correct sub title for other object', () => {
    const subTitle = getEmptyStateSubTitle('object', 'Object');
    expect(subTitle).toBe('Use our API or add your first Object manually');
  });

  it('uses own sentences for workflows and dashboards', () => {
    expect(getEmptyStateSubTitle('workflow', 'Workflow')).toBe(
      'Use our API or add your first workflow manually',
    );
    expect(getEmptyStateSubTitle('dashboard', 'Dashboard')).toBe(
      'Use our API or add your first dashboard manually',
    );
  });

  it('reads correct German for workflows and dashboards', () => {
    i18n.activate('de-DE');
    expect(getEmptyStateSubTitle('workflow', 'Workflow')).toBe(
      'Verwende unsere API oder füge deinen ersten Workflow manuell hinzu',
    );
    expect(getEmptyStateSubTitle('dashboard', 'Dashboard')).toBe(
      'Verwende unsere API oder füge dein erstes Dashboard manuell hinzu',
    );
    i18n.activate('en');
  });
});
