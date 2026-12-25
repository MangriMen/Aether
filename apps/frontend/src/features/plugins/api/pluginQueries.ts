import type { Accessor } from 'solid-js';

import {
  useIsMutating,
  useMutation,
  useQueryClient,
} from '@tanstack/solid-query';

import type { EditPluginSettingsDto } from '@/platform/bindings/plugin';

import { showError } from '@/features/errors';
import { pluginsCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';
import { useAnsweredQuery, useQuery } from '@/shared/query';

import type { PluginId } from '../model/pluginManifest';

import { pluginKeys } from './pluginQueryKeys';
import { pluginsCache, pluginsQueries } from './pluginsCache';

/** Suspends: read its data under a `QueryBoundary`. */
export const usePlugins = () => useQuery(pluginsQueries.list);

/** One plugin, for what is on screen outside a boundary. */
export const useAnsweredPlugin = (id: Accessor<PluginId>) =>
  useAnsweredQuery(() => pluginsQueries.detail(id()));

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
    mutationKey: pluginKeys.syncAll(),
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

/** Whether a sync asked for by the user is under way, from whichever screen asked. */
export const useIsSyncingPlugins = () => {
  const syncing = useIsMutating(() => ({ mutationKey: pluginKeys.syncAll() }));

  return () => syncing() > 0;
};

/**
 * Whether an edit of the plugin's settings is being saved, from whichever screen made it: one
 * that was closed and opened again has a new mutation of its own.
 */
export const useIsEditingPluginSettings = (id: Accessor<PluginId>) => {
  const editing = useIsMutating(() => {
    const pluginId = id();

    return {
      mutationKey: pluginKeys.editSettingsAll(),
      predicate: (mutation) =>
        (mutation.state.variables as { id: PluginId }).id === pluginId,
    };
  });

  return () => editing() > 0;
};

export const useEditPluginSettings = () => {
  const [{ t }] = useTranslation();
  const queryClient = useQueryClient();

  return useMutation(() => ({
    mutationKey: pluginKeys.editSettingsAll(),
    // The re-read is part of the call, not an `onSettled`: solid-query runs that one after the
    // cache has marked the mutation done, and `useIsEditingPluginSettings` would let the next edit
    // start from the old settings. A running plugin may now need a restart, which its state
    // carries.
    mutationFn: async ({
      id,
      editSettings,
    }: {
      id: string;
      editSettings: EditPluginSettingsDto;
    }) => {
      try {
        await pluginsCommands.editSettings(id, editSettings);
      } finally {
        await pluginsCache.invalidate.state(queryClient, id);
      }
    },
    onError: (err, variables) => {
      showError({
        title: t('pluginSettings.failedToUpdateSettings', {
          name: pluginsCache.getData.label(queryClient, variables.id),
        }),
        err,
        t,
      });
    },
  }));
};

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
