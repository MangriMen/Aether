import type { Accessor } from 'solid-js';

import { useMutation } from '@tanstack/solid-query';

import { showError } from '@/features/errors';
import { pluginsCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';
import { useAnsweredQuery } from '@/shared/query';

import type { PluginId } from '../model/pluginManifest';

import { isStalePreviewError } from './pluginImportQueries';
import { pluginsQueries } from './pluginsCache';

/** What an installed plugin may do, to be shown before the user agrees to it. */
export const usePluginPermissionsPreview = (id: Accessor<PluginId>) =>
  useAnsweredQuery(() => pluginsQueries.permissionsPreview(id()));

/**
 * Tells the core that the user agreed to what the preview with `token` showed. The plugin is not
 * enabled by it. A stale preview is left to the caller to report.
 */
export const useConfirmPluginPermissions = () => {
  const [{ t }] = useTranslation();

  return useMutation(() => ({
    mutationFn: ({ id, token }: { id: PluginId; token: string }) =>
      pluginsCommands.confirmPluginPermissions(id, token),
    onError: (err) => {
      if (!isStalePreviewError(err)) {
        showError({ title: t('plugins.permissionsDialog.saveError'), err, t });
      }
    },
  }));
};
