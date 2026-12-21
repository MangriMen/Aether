import type { Accessor } from 'solid-js';

import { render } from '@solidjs/web';
import { QueryClient, QueryClientProvider } from '@tanstack/solid-query';
import { createSignal, flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { PluginUpdateInfoDto } from '@/platform/bindings/plugin';

const commands = vi.hoisted(() => ({
  checkForUpdates: vi.fn(),
}));

vi.mock('@/platform/ipc', () => ({
  pluginsCommands: commands,
  importersCommands: {},
}));

import { pluginKeys } from '../pluginKeys';
import { useUpdatesData } from '../pluginQueries';
import { pluginsCache, pluginsQueries } from '../pluginsCache';

const info = (latestTag: string): PluginUpdateInfoDto => ({
  currentVersion: '1.0.0',
  currentTag: 'v1.0.0',
  latestVersion: latestTag.slice(1),
  latestTag,
  hasUpdate: true,
  allReleases: [],
});

const disposers: (() => void)[] = [];

/** The hook mounted inside a query client, as the app mounts it. */
const useMountedUpdatesData = (
  queryClient: QueryClient,
  id: Accessor<string>,
) => {
  let updates!: ReturnType<typeof useUpdatesData>;

  const container = document.createElement('div');
  document.body.append(container);
  disposers.push(
    render(
      () => (
        <QueryClientProvider client={queryClient}>
          {(() => {
            updates = useUpdatesData(id);
            return null;
          })()}
        </QueryClientProvider>
      ),
      container,
    ),
  );

  return updates;
};

afterEach(() => {
  disposers.splice(0).forEach((dispose) => dispose());
  document.body.innerHTML = '';
  commands.checkForUpdates.mockReset();
});

describe('useUpdatesData', () => {
  it('should_hold_nothing_and_ask_nothing_before_a_check', () => {
    const updates = useMountedUpdatesData(new QueryClient(), () => 'packwiz');

    expect(updates()).toBeUndefined();
    expect(commands.checkForUpdates).not.toHaveBeenCalled();
  });

  it('should_show_what_a_check_put_into_the_cache', () => {
    const queryClient = new QueryClient();
    const updates = useMountedUpdatesData(queryClient, () => 'packwiz');

    queryClient.setQueryData(pluginKeys.updates('packwiz'), info('v2.0.0'));
    flush();

    expect(updates()?.latestTag).toBe('v2.0.0');
  });

  it('should_show_the_updates_fetched_again_after_an_update', async () => {
    const queryClient = new QueryClient();
    const updates = useMountedUpdatesData(queryClient, () => 'packwiz');
    commands.checkForUpdates.mockResolvedValue(info('v3.0.0'));

    await queryClient.fetchQuery(pluginsQueries.updates('packwiz'));

    expect(updates()?.latestTag).toBe('v3.0.0');
  });

  it('should_not_ask_again_when_the_updates_are_invalidated', async () => {
    const queryClient = new QueryClient();
    const updates = useMountedUpdatesData(queryClient, () => 'packwiz');
    queryClient.setQueryData(pluginKeys.updates('packwiz'), info('v2.0.0'));

    await pluginsCache.invalidate.updates(queryClient, 'packwiz');

    expect(commands.checkForUpdates).not.toHaveBeenCalled();
    expect(updates()?.latestTag).toBe('v2.0.0');
  });

  it('should_follow_the_plugin_it_is_given', () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(pluginKeys.updates('packwiz'), info('v2.0.0'));
    queryClient.setQueryData(pluginKeys.updates('other'), info('v5.0.0'));
    const [id, setId] = createSignal('packwiz');
    const updates = useMountedUpdatesData(queryClient, id);

    expect(updates()?.latestTag).toBe('v2.0.0');

    // Once the change settles: the new plugin's entry, not the last one's.
    setId('other');
    flush();

    expect(updates()?.latestTag).toBe('v5.0.0');

    queryClient.setQueryData(pluginKeys.updates('other'), info('v6.0.0'));
    flush();

    expect(updates()?.latestTag).toBe('v6.0.0');
  });

  it('should_stop_observing_the_cache_once_unmounted', () => {
    const queryClient = new QueryClient();
    useMountedUpdatesData(queryClient, () => 'packwiz');
    const query = queryClient
      .getQueryCache()
      .find({ queryKey: pluginKeys.updates('packwiz') });

    expect(query?.getObserversCount()).toBe(1);

    disposers.splice(0).forEach((dispose) => dispose());

    expect(query?.getObserversCount()).toBe(0);
  });
});
