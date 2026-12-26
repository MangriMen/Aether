import type { QueryClient } from '@tanstack/solid-query';
import type { Accessor } from 'solid-js';

import { createSignal, flush } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type {
  PluginUpdateInfoDto,
  ProviderReleaseInfoDto,
} from '@/platform/bindings/plugin';

import { newQueryClient, setupQueryTest } from '@/test/queryTest';

const commands = vi.hoisted(() => ({
  checkForUpdates: vi.fn(),
}));

vi.mock('@/platform/ipc', () => ({
  pluginsCommands: commands,
  importersCommands: {},
}));

import { pluginKeys } from '../pluginQueryKeys';
import { pluginsCache, pluginsQueries } from '../pluginsCache';
import { useUpdatesData } from '../pluginUpdateQueries';

const queryTest = setupQueryTest();

const release = (tagName: string): ProviderReleaseInfoDto => ({
  tagName,
  version: tagName.slice(1),
  isPrerelease: false,
  publishedAt: '',
  htmlUrl: '',
  downloadUrl: '',
});

const info = (
  latestTag: string,
  ...allTags: string[]
): PluginUpdateInfoDto => ({
  currentVersion: '1.0.0',
  currentTag: 'v1.0.0',
  latestVersion: latestTag.slice(1),
  latestTag,
  hasUpdate: true,
  allReleases: allTags.map(release),
});

/** The hook mounted inside a component under a query client, as the app mounts it. */
const mountUpdatesData = (client: QueryClient, id: Accessor<string>) => {
  let updates!: ReturnType<typeof useUpdatesData>;

  const Probe = () => {
    updates = useUpdatesData(id);

    return null;
  };

  queryTest.mount(() => <Probe />, client);

  return () => updates();
};

describe('useUpdatesData', () => {
  // `checkForUpdates` is shared: what one test asked is not what the next one did.
  beforeEach(() => commands.checkForUpdates.mockClear());

  it('should_hold_nothing_and_ask_nothing_before_a_check', () => {
    const updates = mountUpdatesData(newQueryClient(), () => 'packwiz');

    expect(updates()).toBeUndefined();
    expect(commands.checkForUpdates).not.toHaveBeenCalled();
  });

  it('should_show_what_a_check_put_into_the_cache', () => {
    const client = newQueryClient();
    const updates = mountUpdatesData(client, () => 'packwiz');

    client.setQueryData(pluginKeys.updates('packwiz'), info('v2.0.0'));
    flush();

    expect(updates()?.latestTag).toBe('v2.0.0');
    queryTest.expectNothingLeaked();
  });

  it('should_show_a_longer_list_of_releases_when_a_second_check_puts_it_into_the_cache', () => {
    const client = newQueryClient();
    const updates = mountUpdatesData(client, () => 'packwiz');

    client.setQueryData(
      pluginKeys.updates('packwiz'),
      info('v2.0.0', 'v2.0.0', 'v1.0.0'),
    );
    flush();

    expect(updates()?.allReleases.map((r) => r.tagName)).toEqual([
      'v2.0.0',
      'v1.0.0',
    ]);

    client.setQueryData(
      pluginKeys.updates('packwiz'),
      info('v3.0.0', 'v3.0.0', 'v2.0.0', 'v1.0.0'),
    );
    flush();

    expect(updates()?.allReleases.map((r) => r.tagName)).toEqual([
      'v3.0.0',
      'v2.0.0',
      'v1.0.0',
    ]);
    queryTest.expectNothingLeaked();
  });

  it('should_show_the_updates_fetched_again_after_an_update', async () => {
    const client = newQueryClient();
    const updates = mountUpdatesData(client, () => 'packwiz');
    commands.checkForUpdates.mockResolvedValue(info('v3.0.0'));

    await client.fetchQuery(pluginsQueries.updates('packwiz'));
    flush();

    expect(updates()?.latestTag).toBe('v3.0.0');
  });

  it('should_not_ask_again_when_the_updates_are_invalidated', async () => {
    const client = newQueryClient();
    const updates = mountUpdatesData(client, () => 'packwiz');

    client.setQueryData(pluginKeys.updates('packwiz'), info('v2.0.0'));
    commands.checkForUpdates.mockClear();

    await pluginsCache.invalidate.updates(client, 'packwiz');
    flush();

    expect(commands.checkForUpdates).not.toHaveBeenCalled();
    expect(updates()?.latestTag).toBe('v2.0.0');
  });

  it('should_drop_the_shown_check_when_the_build_is_replaced', async () => {
    const client = newQueryClient();
    const updates = mountUpdatesData(client, () => 'packwiz');

    client.setQueryData(pluginKeys.updates('packwiz'), info('v2.0.0'));
    flush();

    await pluginsCache.invalidate.replaced(client, 'packwiz');
    flush();

    expect(updates()).toBeUndefined();
    expect(commands.checkForUpdates).not.toHaveBeenCalled();
  });

  it('should_give_nothing_at_once_when_the_plugin_changes_to_one_not_checked', () => {
    const client = newQueryClient();

    client.setQueryData(pluginKeys.updates('packwiz'), info('v2.0.0'));
    const [id, setId] = createSignal('packwiz');
    // eslint-disable-next-line solid/reactivity
    const updates = mountUpdatesData(client, id);

    expect(updates()?.latestTag).toBe('v2.0.0');

    setId('other');
    flush();

    expect(updates()).toBeUndefined();
    queryTest.expectNothingLeaked();
  });

  it('should_follow_the_plugin_it_is_given', () => {
    const client = newQueryClient();

    client.setQueryData(pluginKeys.updates('packwiz'), info('v2.0.0'));
    client.setQueryData(pluginKeys.updates('other'), info('v5.0.0'));
    const [id, setId] = createSignal('packwiz');
    // eslint-disable-next-line solid/reactivity
    const updates = mountUpdatesData(client, id);

    expect(updates()?.latestTag).toBe('v2.0.0');

    setId('other');
    flush();

    expect(updates()?.latestTag).toBe('v5.0.0');

    client.setQueryData(pluginKeys.updates('other'), info('v6.0.0'));
    flush();

    expect(updates()?.latestTag).toBe('v6.0.0');
  });

  it('should_stop_observing_the_cache_once_unmounted', () => {
    const client = newQueryClient();

    mountUpdatesData(client, () => 'packwiz');
    const query = client
      .getQueryCache()
      .find({ queryKey: pluginKeys.updates('packwiz') });

    expect(query?.getObserversCount()).toBe(1);

    queryTest.unmountAll();

    expect(query?.getObserversCount()).toBe(0);
  });
});
