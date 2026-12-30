import type { Accessor } from 'solid-js';

import { useMutation } from '@tanstack/solid-query';

import { pluginsCommands } from '@/platform/ipc';
import { useAnsweredQuery } from '@/shared/query';

import type { PluginId } from '../model/pluginManifest';

import { pluginsQueries } from './pluginsCache';

/** What an installed plugin may do, to be shown before the user agrees to it. */
export const usePluginPermissionsPreview = (id: Accessor<PluginId>) =>
  useAnsweredQuery(() => pluginsQueries.permissionsPreview(id()));

/**
 * Tells the core that the user agreed to what the preview with `token` showed. The plugin is not
 * enabled by it. A failure is left to the caller to report.
 */
export const useConfirmPluginPermissions = () =>
  useMutation(() => ({
    mutationFn: ({ id, token }: { id: PluginId; token: string }) =>
      pluginsCommands.confirmPluginPermissions(id, token),
  }));
