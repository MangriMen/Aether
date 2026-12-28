import { QueryClient } from '@tanstack/solid-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Plugin } from '../../model/plugin';

const commands = vi.hoisted(() => ({
  list: vi.fn(),
  get: vi.fn(),
  listPluginReleases: vi.fn(),
  previewPluginRelease: vi.fn(),
}));

vi.mock('@/platform/ipc', () => ({
  pluginsCommands: commands,
  importersCommands: {},
}));

import { deferred } from '@/test/deferred';

import { pluginKeys } from '../pluginQueryKeys';
import { pluginsCache, pluginsQueries } from '../pluginsCache';

const plugin = (id: string, restartNeeded = false): Plugin =>
  ({
    manifest: { metadata: { id, name: id } },
    state: { type: 'loaded' },
    restartNeeded,
  }) as unknown as Plugin;

// The cache orders answers by when they began; the clock moves only where a test moves it.
const moveClockOn = () => vi.setSystemTime(Date.now() + 1);

describe('plugins cache', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    queryClient = new QueryClient();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should_seed_detail_from_the_answer_of_the_list', async () => {
    commands.list.mockResolvedValue([plugin('a'), plugin('b')]);

    await queryClient.fetchQuery(pluginsQueries.list());

    expect(pluginsCache.getData.detail(queryClient, 'a')).toEqual(plugin('a'));
    expect(pluginsCache.getData.detail(queryClient, 'b')).toEqual(plugin('b'));
    expect(commands.get).not.toHaveBeenCalled();
  });

  it('should_ask_for_one_plugin_and_patch_the_list_without_making_it_look_fresher', async () => {
    commands.list.mockResolvedValue([plugin('a'), plugin('b')]);
    await queryClient.fetchQuery(pluginsQueries.list());
    const listUpdatedAt = queryClient.getQueryState(
      pluginKeys.list(),
    )!.dataUpdatedAt;
    commands.get.mockResolvedValue(plugin('a', true));

    moveClockOn();
    await pluginsCache.refresh.plugin(queryClient, 'a');

    const list = pluginsCache.getData.list(queryClient)!;
    expect(list.find((p) => p.manifest.metadata.id === 'a')).toEqual(
      plugin('a', true),
    );
    expect(list.find((p) => p.manifest.metadata.id === 'b')).toEqual(
      plugin('b'),
    );
    expect(commands.list).toHaveBeenCalledTimes(1);
    expect(commands.get).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryState(pluginKeys.list())!.dataUpdatedAt).toBe(
      listUpdatedAt,
    );
  });

  it('should_ask_for_the_list_again_when_it_arrived_after_the_get_began', async () => {
    commands.list.mockResolvedValueOnce([plugin('a')]);
    await queryClient.fetchQuery(pluginsQueries.list());
    const slowGet = deferred<Plugin>();
    commands.get.mockReturnValue(slowGet.promise);

    const refresh = pluginsCache.refresh.plugin(queryClient, 'a');
    await vi.waitFor(() => expect(commands.get).toHaveBeenCalledOnce());
    moveClockOn();
    commands.list.mockResolvedValueOnce([plugin('a', true)]);
    await queryClient.fetchQuery({ ...pluginsQueries.list(), staleTime: 0 });
    slowGet.resolve(plugin('a', false));
    await refresh;

    // The list that arrived is not overwritten by the older answer, and is asked for again.
    expect(pluginsCache.getData.list(queryClient)![0]).toEqual(
      plugin('a', true),
    );
    expect(queryClient.getQueryState(pluginKeys.list())!.isInvalidated).toBe(
      true,
    );
  });

  it('should_keep_the_list_marked_for_a_new_read_when_another_plugin_is_refreshed', async () => {
    commands.list.mockResolvedValue([plugin('a'), plugin('b')]);
    await queryClient.fetchQuery(pluginsQueries.list());
    await pluginsCache.invalidate.list(queryClient);
    commands.get.mockResolvedValue(plugin('b', true));

    await pluginsCache.refresh.plugin(queryClient, 'b');

    expect(queryClient.getQueryState(pluginKeys.list())!.isInvalidated).toBe(
      true,
    );
  });

  it('should_wait_out_a_get_already_on_its_way_and_ask_again', async () => {
    commands.list.mockResolvedValue([plugin('a')]);
    await queryClient.fetchQuery(pluginsQueries.list());
    const first = deferred<Plugin>();
    commands.get.mockReturnValueOnce(first.promise);
    commands.get.mockResolvedValueOnce(plugin('a', true));

    const loading = pluginsCache.refresh.plugin(queryClient, 'a');
    await vi.waitFor(() => expect(commands.get).toHaveBeenCalledOnce());
    const failed = pluginsCache.refresh.plugin(queryClient, 'a');
    first.resolve(plugin('a', false));
    await Promise.all([loading, failed]);

    expect(commands.get).toHaveBeenCalledTimes(2);
    expect(pluginsCache.getData.detail(queryClient, 'a')).toEqual(
      plugin('a', true),
    );
  });

  it('should_still_know_the_plugin_from_the_list_when_its_detail_is_gone', async () => {
    commands.list.mockResolvedValue([plugin('a')]);
    await queryClient.fetchQuery(pluginsQueries.list());

    queryClient.removeQueries({ queryKey: pluginKeys.detail('a') });

    expect(pluginsCache.getData.detail(queryClient, 'a')).toEqual(plugin('a'));
  });

  it('should_keep_a_newer_detail_in_both_when_a_list_that_began_earlier_arrives', async () => {
    const slowList = deferred<Plugin[]>();
    commands.list.mockReturnValue(slowList.promise);
    const listing = queryClient.fetchQuery(pluginsQueries.list());
    await vi.waitFor(() => expect(commands.list).toHaveBeenCalledOnce());
    moveClockOn();

    commands.get.mockResolvedValue(plugin('a', true));
    await pluginsCache.refresh.plugin(queryClient, 'a');
    slowList.resolve([plugin('a', false)]);
    await listing;

    expect(pluginsCache.getData.detail(queryClient, 'a')).toEqual(
      plugin('a', true),
    );
    expect(pluginsCache.getData.list(queryClient)![0]).toEqual(
      plugin('a', true),
    );
  });

  it('should_drop_the_detail_of_a_removed_plugin', async () => {
    commands.list.mockResolvedValue([plugin('a')]);
    await queryClient.fetchQuery(pluginsQueries.list());

    await pluginsCache.remove.plugin(queryClient, 'a');

    expect(queryClient.getQueryData(pluginKeys.detail('a'))).toBeUndefined();
    // Nothing observes the list here, so it is marked for the next read.
    expect(queryClient.getQueryState(pluginKeys.list())!.isInvalidated).toBe(
      true,
    );
  });

  it('should_settle_through_the_list_when_the_plugin_cannot_be_read_any_more', async () => {
    commands.list.mockResolvedValue([plugin('a')]);
    await queryClient.fetchQuery(pluginsQueries.list());
    commands.get.mockRejectedValue(new Error('gone'));

    await pluginsCache.refresh.plugin(queryClient, 'a');

    expect(queryClient.getQueryData(pluginKeys.detail('a'))).toBeUndefined();
    // Nothing observes the list here, so it is marked for the next read.
    expect(queryClient.getQueryState(pluginKeys.list())!.isInvalidated).toBe(
      true,
    );
  });
});

describe('plugin release queries', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.resetAllMocks();
    queryClient = new QueryClient();
  });

  it('should_list_the_releases_of_the_given_provider_without_asking_for_an_archive', async () => {
    commands.listPluginReleases.mockResolvedValue({ defaultTag: 'v1' });

    await queryClient.fetchQuery(pluginsQueries.releases('github', 'o/r'));

    expect(commands.listPluginReleases).toHaveBeenCalledWith('github', 'o/r');
    expect(commands.previewPluginRelease).not.toHaveBeenCalled();
  });

  it('should_ask_for_the_tag_and_keep_each_tag_apart_when_previewing', async () => {
    commands.previewPluginRelease
      .mockResolvedValueOnce({ tag: 'v1' })
      .mockResolvedValueOnce({ tag: 'v2' });

    await queryClient.fetchQuery(pluginsQueries.preview('github', 'x', 'v1'));
    await queryClient.fetchQuery(pluginsQueries.preview('github', 'x', 'v2'));

    expect(commands.previewPluginRelease).toHaveBeenLastCalledWith(
      'github',
      'x',
      'v2',
    );
    expect(
      queryClient.getQueryData(
        pluginsQueries.preview('github', 'x', 'v1').queryKey,
      ),
    ).toEqual({ tag: 'v1' });
  });

  it('should_not_preview_until_there_is_a_tag', () => {
    expect(pluginsQueries.preview('github', 'x', '').enabled).toBe(false);
    expect(pluginsQueries.preview('github', 'x', 'v1').enabled).toBe(true);
  });

  it('should_keep_the_preview_of_each_provider_apart_when_the_url_is_the_same', async () => {
    commands.previewPluginRelease
      .mockResolvedValueOnce({ id: 'from-github' })
      .mockResolvedValueOnce({ id: 'from-local' });

    await queryClient.fetchQuery(pluginsQueries.preview('github', 'x', 'v1'));
    await queryClient.fetchQuery(pluginsQueries.preview('local', 'x', 'v1'));

    expect(
      queryClient.getQueryData(
        pluginsQueries.preview('github', 'x', 'v1').queryKey,
      ),
    ).toEqual({ id: 'from-github' });
    expect(
      queryClient.getQueryData(
        pluginsQueries.preview('local', 'x', 'v1').queryKey,
      ),
    ).toEqual({ id: 'from-local' });
  });
});
