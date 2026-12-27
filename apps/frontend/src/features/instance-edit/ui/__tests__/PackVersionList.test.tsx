import { flush } from 'solid-js';
import { expect, it } from 'vitest';

import type { ContentVersion } from '@/features/content';

import { setupQueryTest } from '@/test/queryTest';

import { PackVersionList } from '../PackVersionList';

const queryTest = setupQueryTest();

/** 25 versions, `v1` the oldest, listed in no order of time. */
const VERSIONS = Array.from({ length: 25 }, (_, index) => {
  const number = ((index * 7) % 25) + 1;

  return {
    id: `v${number}`,
    versionNumber: `v${number}`,
    versionType: 'release',
    gameVersions: ['1.21.1'],
    loaders: ['fabric'],
    datePublished: new Date(Date.UTC(2026, 0, number)).toISOString(),
  } as ContentVersion;
});

const mount = (installedId: string) =>
  queryTest.mount(() => (
    <PackVersionList
      versions={VERSIONS}
      installedId={installedId}
      blocked={false}
      onChoose={() => {}}
    />
  )).container;

const listed = (container: HTMLElement) =>
  [...container.querySelectorAll('button[aria-label*="nstall: "]')].map(
    (button) => button.getAttribute('aria-label'),
  );

it('should_open_at_the_page_of_the_installed_version', () => {
  const container = mount('v14');

  expect(listed(container)).toEqual([
    'Install: v19',
    'Install: v18',
    'Install: v17',
    'Install: v16',
    'Install: v15',
    'Reinstall: v14',
  ]);
  expect(
    container.querySelector('li[aria-current="true"]')?.textContent,
  ).toContain('v14');
});

it('should_open_at_the_newest_when_the_installed_version_is_not_listed', () => {
  expect(listed(mount('gone'))[0]).toBe('Install: v25');
});

it('should_show_the_other_versions_when_the_page_is_changed', () => {
  const container = mount('v14');

  [...container.querySelectorAll('button')]
    .find((button) => button.textContent?.trim() === '5')!
    .click();
  flush();

  expect(listed(container)).toEqual(['Install: v1']);
});
