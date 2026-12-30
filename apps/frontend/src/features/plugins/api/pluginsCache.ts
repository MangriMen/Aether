import type { QueryClient } from '@tanstack/solid-query';

import { pluginsCommands } from '@/platform/ipc';
import { invalidateAnew } from '@/shared/query';

import type { Plugin } from '../model/plugin';
import type { PluginId } from '../model/pluginManifest';
import type { PluginSourceType } from '../model/pluginSource';

import { getPluginLabel } from '../model/plugin';
import { pluginKeys } from './pluginQueryKeys';

const PLUGIN_STALE_TIME = 60 * 1000;

// As long as the core keeps the list it asked the provider for.
const RELEASES_STALE_TIME = 60 * 1000;

type PluginList = Awaited<ReturnType<typeof pluginsCommands.list>>;

const pluginIdOf = (plugin: Plugin): PluginId => plugin.manifest.metadata.id;

/**
 * Lays the answer of `list` out as `detail(id)` and returns the list to keep. A detail that
 * arrived after the list request began may be newer than what the list read for that plugin, so
 * it is kept, and the list takes it too: the two never disagree.
 */
const seedDetails = (
  queryClient: QueryClient,
  plugins: PluginList,
  listStartedAt: number,
): PluginList =>
  plugins.map((plugin) => {
    const key = pluginKeys.detail(pluginIdOf(plugin));
    const current = queryClient.getQueryState<Plugin>(key);

    if (current?.data && current.dataUpdatedAt > listStartedAt) {
      return current.data;
    }

    queryClient.setQueryData(key, plugin);

    return plugin;
  });

/**
 * Puts an answer of `get` into the list without making the list look fresher than it is: the
 * list keeps its own `dataUpdatedAt`. A list that arrived after the `get` began may have read
 * the plugin before the change this `get` reports, and when it read it cannot be told: it is
 * asked for again instead. A list still being read is settled by `seedDetails`, which keeps the
 * newer detail. A plugin the list does not hold is not added (that is `list`'s to say).
 */
const patchList = (
  queryClient: QueryClient,
  plugin: Plugin,
  getStartedAt: number,
) => {
  const state = queryClient.getQueryState<PluginList>(pluginKeys.list());

  // A list marked for a new read gets the plugin from it; writing here would clear the mark.
  if (!state?.data || state.isInvalidated) {
    return;
  }

  if (state.dataUpdatedAt > getStartedAt) {
    void queryClient.invalidateQueries({ queryKey: pluginKeys.list() });

    return;
  }

  queryClient.setQueryData<PluginList>(
    pluginKeys.list(),
    (list) =>
      list?.map((item) =>
        pluginIdOf(item) === pluginIdOf(plugin) ? plugin : item,
      ),
    { updatedAt: state.dataUpdatedAt },
  );
};

export const pluginsQueries = {
  // The list is the source of truth: its answer is also what every `detail(id)` is seeded from.
  list: () => ({
    queryKey: pluginKeys.list(),
    queryFn: async ({ client }: { client: QueryClient }) => {
      const startedAt = Date.now();
      const plugins = await pluginsCommands.list();

      return seedDetails(client, plugins, startedAt);
    },
    staleTime: PLUGIN_STALE_TIME,
  }),
  detail: (id: PluginId) => ({
    queryKey: pluginKeys.detail(id),
    queryFn: () => pluginsCommands.get(id),
    staleTime: PLUGIN_STALE_TIME,
    enabled: !!id,
  }),
  skippedDirs: () => ({
    queryKey: pluginKeys.skippedDirs(),
    queryFn: pluginsCommands.listSkippedDirs,
  }),
  settings: (id: PluginId) => ({
    queryKey: pluginKeys.settings(id),
    queryFn: () => pluginsCommands.getSettings(id),
    enabled: !!id,
  }),
  // The README of one version: it changes with an update, which changes the version.
  readme: (id: PluginId, version: string) => ({
    queryKey: pluginKeys.readme(id, version),
    queryFn: () => pluginsCommands.getReadme(id),
    enabled: !!id,
  }),
  apiVersion: () => ({
    queryKey: pluginKeys.apiVersion(),
    queryFn: pluginsCommands.getApiVersion,
  }),
  source: (id: PluginId) => ({
    queryKey: pluginKeys.source(id),
    queryFn: () => pluginsCommands.getPluginSource(id),
    enabled: !!id,
  }),
  updates: (id: PluginId) => ({
    queryKey: pluginKeys.updates(id),
    queryFn: () => pluginsCommands.checkForUpdates(id),
    enabled: !!id,
  }),
  // Compared with the version installed, which can change meanwhile: asked for again each time it
  // is shown. The core keeps the archive, so that downloads nothing again.
  updatePreview: (id: PluginId, tag: string) => ({
    queryKey: pluginKeys.updatePreview(id, tag),
    queryFn: () => pluginsCommands.previewPluginUpdate(id, tag),
    enabled: !!id && tag.length > 0,
    staleTime: 0,
  }),
  // Registered once at startup and never changed while the app runs.
  providers: () => ({
    queryKey: pluginKeys.providers(),
    queryFn: pluginsCommands.getAvailableProviders,
    staleTime: Infinity,
  }),
  // The releases that can be installed and the tag to start from; no archive is downloaded.
  releases: (provider: PluginSourceType, url: string) => ({
    queryKey: pluginKeys.releases(provider, url),
    // Carries the URL it was asked for, so a reader can tell the list of another URL.
    queryFn: async () => ({
      ...(await pluginsCommands.listPluginReleases(provider, url)),
      url,
    }),
    enabled: url.length > 0,
    staleTime: RELEASES_STALE_TIME,
  }),
  // What a local archive asks for and would replace. Read again only when asked, so what is
  // shown does not change under the user.
  importPreview: (path: string) => ({
    queryKey: pluginKeys.importPreview(path),
    queryFn: () => pluginsCommands.previewPluginImport(path),
    enabled: path.length > 0,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  }),
  // What an installed plugin may do, for the question before it is enabled. As the preview above,
  // read again only when asked.
  permissionsPreview: (id: PluginId) => ({
    queryKey: pluginKeys.permissionsPreview(id),
    queryFn: () => pluginsCommands.previewPluginPermissions(id),
    enabled: !!id,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  }),
  // What the archive of one release asks for and would replace. `tag` is one of the listed
  // releases; empty while the list is still loading. What is installed can change meanwhile: read
  // again each time it is shown, but not under the user. The core keeps the archive, so that
  // downloads nothing again.
  preview: (provider: PluginSourceType, url: string, tag: string) => ({
    queryKey: pluginKeys.preview(provider, url, tag),
    queryFn: () => pluginsCommands.previewPluginRelease(provider, url, tag),
    enabled: url.length > 0 && tag.length > 0,
    staleTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  }),
} as const;

export const pluginsCache = {
  getData: {
    list: (queryClient: QueryClient) =>
      queryClient.getQueryData<
        Awaited<ReturnType<typeof pluginsCommands.list>>
      >(pluginKeys.list()),
    // The list holds the plugin too, so a detail the garbage collector took does not lose it.
    detail: (queryClient: QueryClient, id: PluginId) =>
      queryClient.getQueryData<Plugin>(pluginKeys.detail(id)) ??
      pluginsCache.getData
        .list(queryClient)
        ?.find((plugin) => pluginIdOf(plugin) === id),
    /** How to name the plugin in a message: by its id alone when the cache does not hold it. */
    label: (queryClient: QueryClient, id: PluginId) =>
      getPluginLabel(
        id,
        pluginsCache.getData.detail(queryClient, id)?.manifest.metadata.name,
      ),
    /** Whether the last read of the plugin's settings failed: what is cached is then older. */
    settingsReadFailed: (queryClient: QueryClient, id: PluginId) =>
      queryClient.getQueryState(pluginKeys.settings(id))?.status === 'error',
  },
  invalidate: {
    all: (queryClient: QueryClient) =>
      invalidateAnew(queryClient, { queryKey: pluginKeys.all }),
    // A plugin's build was replaced, or put in anew: what a check for updates found was about
    // the build before, and is never asked for again on its own.
    replaced: async (queryClient: QueryClient, id: PluginId) => {
      // Reset, not removed: an answer on screen outlives a removal.
      await queryClient.resetQueries({ queryKey: pluginKeys.updates(id) });
      queryClient.removeQueries({ queryKey: pluginKeys.updatePreview(id) });
      await pluginsCache.invalidate.all(queryClient);
    },
    commandApprovals: (queryClient: QueryClient) =>
      invalidateAnew(queryClient, {
        queryKey: pluginKeys.commandApprovals(),
      }),
    // Importers are registered by the plugins that are running, so the list changes
    // with a plugin's state.
    importers: (queryClient: QueryClient) =>
      invalidateAnew(queryClient, { queryKey: pluginKeys.importers() }),
    list: (queryClient: QueryClient) =>
      invalidateAnew(queryClient, { queryKey: pluginKeys.list() }),
    settings: (queryClient: QueryClient, id: PluginId) =>
      invalidateAnew(queryClient, { queryKey: pluginKeys.settings(id) }),
    source: (queryClient: QueryClient, id: PluginId) =>
      invalidateAnew(queryClient, { queryKey: pluginKeys.source(id) }),
    updates: (queryClient: QueryClient, id: PluginId) =>
      invalidateAnew(queryClient, { queryKey: pluginKeys.updates(id) }),
    // The plugin's state and what it is computed from: its settings decide whether a running
    // plugin needs a restart. Only this plugin is asked for again; the list gets its new state.
    state: async (queryClient: QueryClient, id: PluginId) => {
      await pluginsCache.refresh.plugin(queryClient, id);
      await pluginsCache.invalidate.settings(queryClient, id);
      await pluginsCache.invalidate.importers(queryClient);
    },
    full: async (queryClient: QueryClient, id: PluginId) => {
      // Taken against the version that was installed: never shown for another one.
      queryClient.removeQueries({ queryKey: pluginKeys.updatePreview(id) });
      await pluginsCache.refresh.plugin(queryClient, id);
      await pluginsCache.invalidate.settings(queryClient, id);
      await pluginsCache.invalidate.source(queryClient, id);
      await pluginsCache.invalidate.updates(queryClient, id);
      await pluginsCache.invalidate.importers(queryClient);
    },
  },
  refresh: {
    /**
     * Drops what the last check found, which was about the version before, and checks again
     * without being waited for. A check that fails leaves the plugin as not checked.
     */
    updates: async (queryClient: QueryClient, id: PluginId) => {
      await queryClient.resetQueries({ queryKey: pluginKeys.updates(id) });
      void queryClient.prefetchQuery(pluginsQueries.updates(id));
    },
    /**
     * Asks for the plugin again and hands the answer to the list too. A plugin that cannot be
     * read any more (removed meanwhile) is for the list to settle.
     */
    plugin: async (queryClient: QueryClient, id: PluginId) => {
      // A request already on its way began before this change was reported, so it may carry the
      // state from before it: it is waited out and the plugin asked for anew.
      if (queryClient.isFetching({ queryKey: pluginKeys.detail(id) }) > 0) {
        await queryClient
          .fetchQuery({ ...pluginsQueries.detail(id), staleTime: 0 })
          .catch(() => undefined);
      }

      const startedAt = Date.now();

      try {
        const plugin = await queryClient.fetchQuery({
          ...pluginsQueries.detail(id),
          staleTime: 0,
        });

        patchList(queryClient, plugin, startedAt);
      } catch {
        queryClient.removeQueries({ queryKey: pluginKeys.detail(id) });
        await pluginsCache.invalidate.list(queryClient);
      }
    },
  },
  remove: {
    /** The plugin is gone: nothing may serve its old state. */
    plugin: async (queryClient: QueryClient, id: PluginId) => {
      queryClient.removeQueries({ queryKey: pluginKeys.detail(id) });
      await pluginsCache.invalidate.list(queryClient);
      await pluginsCache.invalidate.settings(queryClient, id);
      await pluginsCache.invalidate.source(queryClient, id);
      await pluginsCache.invalidate.updates(queryClient, id);
      await pluginsCache.invalidate.importers(queryClient);
    },
  },
  load: {
    /**
     * As `getData.label`, but asks for a plugin the cache does not hold: a question about access
     * has to name it before the plugin list was ever shown. The id alone when that fails.
     */
    label: async (queryClient: QueryClient, id: PluginId) => {
      if (!pluginsCache.getData.detail(queryClient, id)) {
        await queryClient
          .ensureQueryData(pluginsQueries.detail(id))
          .catch(() => undefined);
      }

      return pluginsCache.getData.label(queryClient, id);
    },
  },
  prefetch: {
    settings: (queryClient: QueryClient, id: PluginId) =>
      queryClient.prefetchQuery(pluginsQueries.settings(id)),
  },
};
