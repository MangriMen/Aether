import { describe, expect, it } from 'vitest';

import { setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

import type { Plugin } from '../../model/plugin';

import { PluginSourceBadge } from '../PluginSourceBadge';

const queryTest = setupQueryTest();

const mount = (origin: Plugin['origin']) =>
  queryTest
    .mount(() => <PluginSourceBadge origin={origin} />)
    .container.querySelector<HTMLElement>('[role=img]')!;

/** What the badge says once the keyboard is on it. */
const explanation = async (badge: HTMLElement) => {
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }));
  badge.focus();
  await waitUntil(() =>
    expect(document.querySelector('[role=tooltip]')).toBeTruthy(),
  );

  return document.querySelector('[role=tooltip]')!.textContent;
};

describe('PluginSourceBadge', () => {
  it('should_name_the_repository_when_the_launcher_installed_the_plugin', async () => {
    const badge = mount({ type: 'release', identifier: 'owner/repo' });

    expect(badge.ariaLabel).toBe('Installed from GitHub');
    expect(await explanation(badge)).toContain('a release of owner/repo');
  });

  it('should_tell_how_to_confirm_the_source_when_only_the_folder_names_it', async () => {
    const badge = mount({ type: 'unconfirmed' });

    expect(badge.ariaLabel).toBe('Source not confirmed');
    expect(await explanation(badge)).toContain('To confirm the source');
  });

  it('should_say_the_files_are_not_checked_when_the_plugin_came_from_this_computer', async () => {
    const badge = mount({ type: 'local' });

    expect(badge.ariaLabel).toBe('Local installation');
    expect(await explanation(badge)).toContain('is not checked');
  });
});
