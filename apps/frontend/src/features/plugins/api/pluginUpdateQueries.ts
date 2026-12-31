import type { Accessor } from 'solid-js';

import {
  useMutation,
  useMutationState,
  useQueryClient,
} from '@tanstack/solid-query';

import type {
  ConfirmedPluginUpdateDto,
  PluginUpdateInfoDto,
} from '@/platform/bindings/plugin';

import { showError } from '@/features/errors';
import { pluginsCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';
import { useAnsweredQuery } from '@/shared/query';

import type { PluginId } from '../model/pluginManifest';

import { isStalePreviewError } from './pluginImportQueries';
import { pluginKeys } from './pluginQueryKeys';
import { pluginsCache, pluginsQueries } from './pluginsCache';
import { warnIfRestartRequired } from './warnIfRestartRequired';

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
        persistent: false,
      });
    },
  }));
};

/** Whether an update of the plugin is under way, from whichever dialog started it. */
export const useIsUpdatingPlugin = (id: Accessor<PluginId>) => {
  const pending = useMutationState(() => ({
    filters: { mutationKey: pluginKeys.updateAll(), status: 'pending' },
    select: (mutation) => (mutation.state.variables as { id?: string })?.id,
  }));

  return () => pending().includes(id());
};

/** What release `tag` of an installed plugin asks for, against the installed version. */
export const usePluginUpdatePreview = (
  id: Accessor<PluginId>,
  tag: Accessor<string>,
) => useAnsweredQuery(() => pluginsQueries.updatePreview(id(), tag()));

/**
 * Installs over the plugin the update the user saw in its preview, every part as it was given
 * there: the core installs that or nothing. A stale preview is left to the caller to report.
 */
export const useUpdatePlugin = () => {
  const [{ t }] = useTranslation();
  const queryClient = useQueryClient();

  return useMutation(() => ({
    mutationKey: pluginKeys.updateAll(),
    mutationFn: ({
      id,
      update,
    }: {
      id: PluginId;
      update: ConfirmedPluginUpdateDto;
    }) => pluginsCommands.updatePlugin(id, update),
    onSuccess: async (outcome, { id }) => {
      warnIfRestartRequired(
        outcome,
        pluginsCache.getData.label(queryClient, id),
        t,
      );
      await pluginsCache.invalidate.full(queryClient, id);
      await pluginsCache.refresh.updates(queryClient, id);
    },
    onError: (err, { id }) => {
      if (isStalePreviewError(err)) {
        return;
      }

      showError({
        title: t('plugins.failedToUpdatePlugin', {
          name: pluginsCache.getData.label(queryClient, id),
        }),
        err,
        t,
      });
    },
  }));
};
