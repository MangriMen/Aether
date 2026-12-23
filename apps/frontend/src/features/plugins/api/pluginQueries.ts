import type { Accessor } from 'solid-js';

import {
  useMutation,
  useMutationState,
  useQueryClient,
} from '@tanstack/solid-query';

import type {
  EditPluginSettingsDto,
  PluginUpdateInfoDto,
} from '@/platform/bindings/plugin';

import { showError, isLauncherError } from '@/features/errors';
import { pluginsCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';
import { useAnsweredQuery, useQuery } from '@/shared/query';
import { showToast } from '@/shared/ui-kit';

import type { PluginId } from '../model/pluginManifest';
import type { PluginSourceType } from '../model/pluginSource';

import { pluginKeys } from './pluginQueryKeys';
import { pluginsCache, pluginsQueries } from './pluginsCache';

/** Suspends: read its data under a `QueryBoundary`. */
export const usePlugins = () => useQuery(pluginsQueries.list);

export const useSkippedPluginDirs = () =>
  useAnsweredQuery(pluginsQueries.skippedDirs);

/** Suspends: read its data under a `QueryBoundary`. */
export const usePluginSettings = (id: Accessor<PluginId>) =>
  useQuery(() => pluginsQueries.settings(id()));

export const usePluginReadme = (
  id: Accessor<PluginId>,
  version: Accessor<string>,
) => useAnsweredQuery(() => pluginsQueries.readme(id(), version()));

export const useApiVersion = () => useAnsweredQuery(pluginsQueries.apiVersion);

export const useSyncPlugins = () => {
  const queryClient = useQueryClient();
  const [{ t }] = useTranslation();

  return useMutation(() => ({
    mutationFn: pluginsCommands.sync,
    onSuccess: () => pluginsCache.invalidate.all(queryClient),
    onError: (err) => {
      showError({
        title: t('plugins.syncError'),
        err,
        t,
      });
    },
  }));
};

export const isIncompatibleApiVersionError = (err: unknown): boolean =>
  isLauncherError(err) &&
  err.type === 'plugin' &&
  err.payload.code === 'INCOMPATIBLE_API_VERSION';

/**
 * The core refuses to enable a plugin with a reason (hash mismatch, missing host function, id
 * clash...); it is shown here. A caller that offers to force-enable on an incompatible API
 * version says so with `offersForceEnable`, and that refusal is left to its dialog.
 */
export const useEnablePlugin = (options?: { offersForceEnable?: boolean }) => {
  const [{ t }] = useTranslation();
  const queryClient = useQueryClient();

  return useMutation(() => ({
    mutationKey: pluginKeys.toggleAll(),
    mutationFn: pluginsCommands.enable,
    onSuccess: (_, id) => pluginsCache.invalidate.full(queryClient, id),
    onError: (err) => {
      if (options?.offersForceEnable && isIncompatibleApiVersionError(err)) {
        return;
      }

      showError({ title: t('plugin.enableError'), err, t });
    },
  }));
};

export const useForceEnablePlugin = () => {
  const [{ t }] = useTranslation();
  const queryClient = useQueryClient();

  return useMutation(() => ({
    mutationKey: pluginKeys.toggleAll(),
    mutationFn: pluginsCommands.forceEnable,
    onSuccess: (_, id) => pluginsCache.invalidate.full(queryClient, id),
    onError: (err) => {
      showError({ title: t('plugin.enableError'), err, t });
    },
  }));
};

export const useDisablePlugin = () => {
  const [{ t }] = useTranslation();
  const queryClient = useQueryClient();

  return useMutation(() => ({
    mutationKey: pluginKeys.toggleAll(),
    mutationFn: pluginsCommands.disable,
    onSuccess: (_, id) => pluginsCache.invalidate.full(queryClient, id),
    onError: (err) => {
      showError({ title: t('plugin.disableError'), err, t });
    },
  }));
};

/**
 * Restarts a running plugin, so that changed folders take effect. A busy plugin refuses
 * (`Busy`) and the refusal is shown, not retried. Attempts share one mutation key so that
 * {@link useLastPluginReload} can show a refusal from another button.
 */
export const useReloadPlugin = () => {
  const [{ t }] = useTranslation();
  const queryClient = useQueryClient();

  return useMutation(() => ({
    mutationKey: pluginKeys.reloadAll(),
    mutationFn: (id: PluginId) => pluginsCommands.reload(id),
    onSettled: (_, __, id) => pluginsCache.invalidate.state(queryClient, id),
    onError: (err) => {
      showError({ title: t('plugin.restartFailed'), err, t });
    },
  }));
};

/**
 * The last restart of the plugin, from whichever button asked for it: `undefined` before any.
 * `mutationId` tells attempts apart, so the caller can ignore one it has already dismissed.
 */
export const useLastPluginReload = (id: Accessor<PluginId>) => {
  const states = useMutationState(() => ({
    filters: { mutationKey: pluginKeys.reloadAll() },
    select: (mutation) => ({
      id: mutation.state.variables,
      status: mutation.state.status,
      error: mutation.state.error,
      mutationId: mutation.mutationId,
    }),
  }));

  return () =>
    states()
      .filter((state) => state.id === id())
      .at(-1);
};

export const useEditPluginSettings = () => {
  const [{ t }] = useTranslation();
  const queryClient = useQueryClient();

  return useMutation(() => ({
    mutationFn: ({
      id,
      editSettings,
    }: {
      id: string;
      editSettings: EditPluginSettingsDto;
    }) => pluginsCommands.editSettings(id, editSettings),
    // A running plugin may now need a restart, which its state carries.
    onSettled: (_, __, variables) =>
      pluginsCache.invalidate.state(queryClient, variables.id),
    onError: (err, variables) => {
      const plugin = pluginsCache.getData.detail(queryClient, variables.id);

      const name =
        plugin?.manifest.metadata.name ??
        plugin?.manifest.metadata.id ??
        '"unknown"';

      showError({
        title: t('pluginSettings.failedToUpdateSettings', {
          name,
        }),
        err,
        t,
      });
    },
  }));
};

/** Shared shape of the access grants: a `dryRun` changes nothing and only tells if it is `needed`. */
const useGrantPluginAccess = <
  Variables extends { id: PluginId; dryRun: boolean },
  Access extends { type: string },
>(options: {
  grant: (variables: Variables) => Promise<Access>;
  onGranted: (
    access: Extract<Access, { type: 'granted' }>,
    id: PluginId,
    queryClient: ReturnType<typeof useQueryClient>,
  ) => Parameters<typeof showToast>[0];
  /** Read on failure, so the title follows a locale switched after the hook was set up. */
  failedTitle: () => string | undefined;
}) => {
  const [{ t }] = useTranslation();
  const queryClient = useQueryClient();

  return useMutation(() => ({
    mutationFn: options.grant,
    onSuccess: (access, variables) => {
      if (access.type !== 'granted') {
        return;
      }

      showToast(
        options.onGranted(
          access as Extract<Access, { type: 'granted' }>,
          variables.id,
          queryClient,
        ),
      );
    },
    onError: (err) => {
      showError({ title: options.failedTitle(), err, t });
    },
  }));
};

/**
 * Gives a plugin read access to the folder of a file the user named for it. With `dryRun` nothing
 * changes: the answer says whether the plugin lacks the folder (`needed`), so the user is asked
 * only then. The plugin restarts to see the folder, so a busy plugin refuses and the user retries
 * later.
 */
export const useGrantPluginFolderAccess = () => {
  const [{ t }] = useTranslation();

  return useGrantPluginAccess({
    grant: ({
      id,
      filePath,
      dryRun,
    }: {
      id: PluginId;
      filePath: string;
      dryRun: boolean;
    }) => pluginsCommands.grantFolderAccess(id, filePath, dryRun),
    onGranted: (access, id, queryClient) => {
      void pluginsCache.invalidate.state(queryClient, id);

      return {
        title: t('pluginSettings.folderAccessGranted'),
        description: access.folder,
      };
    },
    failedTitle: () => t('pluginSettings.folderAccessFailed'),
  });
};

/**
 * Lets a plugin reach the host of a URL the user gave it. With `dryRun` nothing changes: the
 * answer says whether the plugin lacks the host (`needed`), so the user is asked only then. No
 * restart: the plugin's requests read its hosts on every call.
 */
export const useGrantPluginHostAccess = () => {
  const [{ t }] = useTranslation();

  return useGrantPluginAccess({
    grant: ({
      id,
      url,
      dryRun,
    }: {
      id: PluginId;
      url: string;
      dryRun: boolean;
    }) => pluginsCommands.grantHostAccess(id, url, dryRun),
    onGranted: (access, id, queryClient) => {
      void pluginsCache.invalidate.settings(queryClient, id);

      return {
        title: t('pluginSettings.hostAccessGranted'),
        description: access.host,
      };
    },
    failedTitle: () => t('pluginSettings.hostAccessFailed'),
  });
};

/**
 * Lets a plugin reach the host and port of a URL at a local address (in the user's network or
 * on this computer), which its requests are refused otherwise. Only after the user confirmed
 * it. No restart: the plugin's requests read its hosts on every call.
 */
export const useGrantPluginLocalHostAccess = () => {
  const [{ t }] = useTranslation();

  return useGrantPluginAccess({
    grant: ({
      id,
      url,
      dryRun,
    }: {
      id: PluginId;
      url: string;
      dryRun: boolean;
    }) => pluginsCommands.grantLocalHostAccess(id, url, dryRun),
    onGranted: (access, id, queryClient) => {
      void pluginsCache.invalidate.settings(queryClient, id);

      return {
        title: t('pluginSettings.localHostAccessGranted'),
        description: access.host,
      };
    },
    failedTitle: () => t('pluginSettings.localHostAccessFailed'),
  });
};

/**
 * A dry run of the local grant that shows nothing: whether the plugin would need the host and
 * port of `url` as a local address. Rejects when the URL is no local address to grant (a public
 * address literal, say), which the caller reads as "ask for it as an ordinary host".
 */
export const checkPluginLocalHostAccess = (id: PluginId, url: string) =>
  pluginsCommands.grantLocalHostAccess(id, url, true);

export const useOpenPluginFolder = () => {
  const [{ t }] = useTranslation();

  return useMutation(() => ({
    mutationFn: pluginsCommands.openPluginsFolder,
    onError: (err) => {
      showError({
        title: t('plugins.openPluginsFolderError'),
        err,
        t,
      });
    },
  }));
};

export const useImportPlugins = () => {
  const [{ t }] = useTranslation();

  return useMutation(() => ({
    mutationFn: pluginsCommands.import,
    onError: (err) => {
      showError({
        title: t('plugins.failedToImport'),
        err,
        t,
      });
    },
  }));
};

export const useRemovePlugin = () => {
  const [{ t }] = useTranslation();
  const queryClient = useQueryClient();

  return useMutation(() => ({
    mutationKey: pluginKeys.removeAll(),
    mutationFn: pluginsCommands.remove,
    onSuccess: (_, id) => pluginsCache.remove.plugin(queryClient, id),
    onError: (err, id) => {
      const plugin = pluginsCache.getData.detail(queryClient, id);

      const name =
        plugin?.manifest.metadata.name ??
        plugin?.manifest.metadata.id ??
        '"unknown"';

      showError({
        title: t('plugins.failedToRemove', {
          name,
        }),
        err,
        t,
      });
    },
  }));
};

// ── GitHub / Remote source hooks ──

/**
 * The updates found by the last check of the plugin, from the cache: never fetched here. Observing
 * keeps the entry in the cache while it is shown.
 */
export const useUpdatesData = (id: Accessor<PluginId>) => {
  const { data } = useAnsweredQuery(() => ({
    ...pluginsQueries.updates(id()),
    enabled: false,
  }));

  return (): PluginUpdateInfoDto | undefined => data();
};

/** Whether the check that follows an update is under way: it is not the mutation below. */
export const useIsRecheckingUpdates = (id: Accessor<PluginId>) =>
  useAnsweredQuery(() => ({
    ...pluginsQueries.updates(id()),
    enabled: false,
  })).isFetching;

/** Manually check for updates and cache the result. */
export const useCheckPluginUpdates = () => {
  const queryClient = useQueryClient();
  const [{ t }] = useTranslation();

  return useMutation(() => ({
    mutationFn: (id: string) => pluginsCommands.checkForUpdates(id),
    onSuccess: (data, id) => {
      queryClient.setQueryData(pluginKeys.updates(id), data);
    },
    onError: (err) => {
      showError({
        title: t('plugins.updateCheckError'),
        err,
        t,
      });
    },
  }));
};

/** Suspends: read its data under a `QueryBoundary`. */
export const usePluginProviders = () => useQuery(pluginsQueries.providers);

/** The providers for what is on screen outside the boundary. */
export const useAnsweredPluginProviders = () =>
  useAnsweredQuery(pluginsQueries.providers);

export const usePluginReleases = (
  provider: PluginSourceType,
  url: Accessor<string>,
) => useAnsweredQuery(() => pluginsQueries.releases(provider, url()));

export const usePluginPreview = (
  provider: PluginSourceType,
  url: Accessor<string>,
  tag: Accessor<string>,
) => useAnsweredQuery(() => pluginsQueries.preview(provider, url(), tag()));

/** Whether an update of the plugin is under way, from whichever dialog started it. */
export const useIsUpdatingPlugin = (id: Accessor<PluginId>) => {
  const pending = useMutationState(() => ({
    filters: { mutationKey: pluginKeys.updateAll(), status: 'pending' },
    select: (mutation) => (mutation.state.variables as { id?: string })?.id,
  }));

  return () => pending().includes(id());
};

/**
 * Whether the plugin is being enabled, disabled, updated or removed, from whichever button
 * started it: no other of these may start meanwhile.
 */
export const useIsPluginBusy = (id: Accessor<PluginId>) => {
  // Each of these has the plugin itself as its variable.
  const toggling = useMutationState(() => ({
    filters: { mutationKey: pluginKeys.toggleAll(), status: 'pending' },
    select: (mutation) => mutation.state.variables,
  }));
  const removing = useMutationState(() => ({
    filters: { mutationKey: pluginKeys.removeAll(), status: 'pending' },
    select: (mutation) => mutation.state.variables,
  }));
  const isUpdating = useIsUpdatingPlugin(id);

  return () =>
    isUpdating() || toggling().includes(id()) || removing().includes(id());
};

/** What release `tag` of an installed plugin asks for, against the installed version. */
export const usePluginUpdatePreview = (
  id: Accessor<PluginId>,
  tag: Accessor<string>,
) => useAnsweredQuery(() => pluginsQueries.updatePreview(id(), tag()));

/**
 * Installs release `tag` over the plugin. `archiveSha256` is the hash of the archive the user
 * saw in the update preview: the core installs that archive or nothing.
 */
export const useUpdatePlugin = () => {
  const [{ t }] = useTranslation();
  const queryClient = useQueryClient();

  return useMutation(() => ({
    mutationKey: pluginKeys.updateAll(),
    mutationFn: ({
      id,
      tag,
      archiveSha256,
    }: {
      id: string;
      tag: string;
      archiveSha256: string;
    }) => pluginsCommands.updatePlugin(id, tag, archiveSha256),
    onSuccess: async (_, { id }) => {
      await pluginsCache.invalidate.full(queryClient, id);
      await pluginsCache.refresh.updates(queryClient, id);
    },
    onError: (err, { id }) => {
      const plugin = pluginsCache.getData.detail(queryClient, id);

      const name =
        plugin?.manifest.metadata.name ??
        plugin?.manifest.metadata.id ??
        '"unknown"';

      showError({
        title: t('plugins.failedToUpdatePlugin', {
          name,
        }),
        err,
        t,
      });
    },
  }));
};

export const useInstallPluginFromProvider = () => {
  const [{ t }] = useTranslation();
  const queryClient = useQueryClient();

  return useMutation(() => ({
    mutationFn: ({
      sourceType,
      identifier,
      tagName,
      archiveSha256,
    }: {
      sourceType: PluginSourceType;
      identifier: string;
      tagName: string;
      archiveSha256: string;
    }) =>
      pluginsCommands.installPluginFromProvider(
        sourceType,
        identifier,
        tagName,
        archiveSha256,
      ),
    onSuccess: () => pluginsCache.invalidate.all(queryClient),
    onError: (err) => {
      showError({
        title: t('plugins.installFromGithubError'),
        err,
        t,
      });
    },
  }));
};
