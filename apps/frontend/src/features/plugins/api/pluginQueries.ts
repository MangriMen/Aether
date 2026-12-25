import type { Accessor } from 'solid-js';

import { useMutation, useQueryClient } from '@tanstack/solid-query';

import type { EditPluginSettingsDto } from '@/platform/bindings/plugin';

import { showError } from '@/features/errors';
import { pluginsCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';
import { useAnsweredQuery, useQuery } from '@/shared/query';

import type { PluginId } from '../model/pluginManifest';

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
