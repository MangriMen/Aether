import type { Accessor } from 'solid-js';

import { useMutation, useQueryClient } from '@tanstack/solid-query';

import { isLauncherError, showError } from '@/features/errors';
import { pluginsCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';
import { useAnsweredQuery } from '@/shared/query';

import type { PluginId } from '../model/pluginManifest';

import { pluginKeys } from './pluginQueryKeys';
import { pluginsCache, pluginsQueries } from './pluginsCache';
import { warnIfRestartRequired } from './warnIfRestartRequired';

/** The install refused because what the preview showed no longer holds. */
export const isStalePreviewError = (error: unknown): boolean =>
  isLauncherError(error) &&
  error.type === 'plugin' &&
  (error.payload.code === 'ARCHIVE_CHANGED_SINCE_PREVIEW' ||
    error.payload.code === 'REPLACED_PLUGIN_CHANGED');

export const usePluginImportPreview = (path: Accessor<string>) =>
  useAnsweredQuery(() => pluginsQueries.importPreview(path()));

/**
 * Imports the archive at `path`. `archiveSha256` and `replacesToken` are those the preview gave:
 * the core installs what was shown over what was shown, or nothing. A stale preview is left to
 * the caller to report.
 */
export const useImportPlugin = () => {
  const [{ t }] = useTranslation();
  const queryClient = useQueryClient();

  return useMutation(() => ({
    mutationFn: ({
      path,
      archiveSha256,
      replacesToken,
    }: {
      id: PluginId;
      name: string;
      path: string;
      archiveSha256: string;
      replacesToken: string | null;
    }) => pluginsCommands.import(path, archiveSha256, replacesToken),
    onSuccess: async (outcome, { id, name }) => {
      warnIfRestartRequired(outcome, name, t);
      // The imported build has no source to update from: what a check found is about another.
      queryClient.removeQueries({ queryKey: pluginKeys.updates(id) });
      await pluginsCache.invalidate.all(queryClient);
    },
    onError: (err) => {
      if (!isStalePreviewError(err)) {
        showError({
          title: t('plugins.failedToImport'),
          err,
          t,
        });
      }
    },
  }));
};
