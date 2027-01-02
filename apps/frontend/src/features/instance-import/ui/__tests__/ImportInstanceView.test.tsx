import { describe, expect, it } from 'vitest';

import type { ImporterCapabilityEntry } from '@/features/plugins';

import { setupQueryTest } from '@/test/queryTest';

import { ImportInstanceView } from '../ImportInstanceView';

const importer = (id: string): ImporterCapabilityEntry => ({
  pluginId: id,
  capability: {
    id,
    name: id,
    icon: null,
    fieldLabel: `${id} file`,
    pickFolder: false,
    supportedExtensions: [],
  },
});

const queryTest = setupQueryTest();

const mount = (...ids: string[]) =>
  queryTest.mount(() => (
    <ImportInstanceView
      importers={ids.map(importer)}
      footerButtons={() => <button type='submit'>Import</button>}
    />
  )).container;

const tabs = (host: HTMLElement) =>
  [...host.querySelectorAll('[role="tab"]')].map((tab) => tab.textContent);

describe('ImportInstanceView', () => {
  it('should_show_no_importer_tabs_when_there_is_one_importer', () => {
    const host = mount('packwiz');

    expect(tabs(host)).toEqual([]);
    expect(host.querySelector('label')?.textContent).toBe('packwiz file');
  });

  it('should_show_the_importer_tabs_when_there_are_two', () => {
    const host = mount('packwiz', 'mmc');

    expect(tabs(host)).toEqual(['packwiz', 'mmc']);
  });
});
