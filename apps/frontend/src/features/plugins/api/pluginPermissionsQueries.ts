import type { Accessor } from 'solid-js';

import { useMutation, useQueryClient } from '@tanstack/solid-query';

import { pluginsCommands } from '@/platform/ipc';
import { useAnsweredQuery } from '@/shared/query';

import type { PluginId } from '../model/pluginManifest';

import { pluginsCache, pluginsQueries } from './pluginsCache';

/** What an installed plugin may do, to be shown before the user agrees to it. */
export const usePluginPermissionsPreview = (id: Accessor<PluginId>) =>
  useAnsweredQuery(() => pluginsQueries.permissionsPreview(id()));

type PluginPermissionsAnswer = {
  id: PluginId;
  token: string;
  /** The new access is taken out of the plugin's settings instead of being agreed to. */
  declinesNewAccess: boolean;
};

/**
 * Tells the core what the user decided about what the preview with `token` showed, so that the
 * plugin may be enabled. It is not enabled by it. A failure is left to the caller to report.
 */
export const useAnswerPluginPermissions = () => {
  const queryClient = useQueryClient();

  return useMutation(() => ({
    mutationFn: ({ id, token, declinesNewAccess }: PluginPermissionsAnswer) =>
      declinesNewAccess
        ? pluginsCommands.declineNewPluginAccess(id, token)
        : pluginsCommands.confirmPluginPermissions(id, token),
    // Not waited for: the plugin is still to be enabled.
    onSuccess: (_, { id }) => {
      void pluginsCache.invalidate.settings(queryClient, id);
    },
  }));
};
