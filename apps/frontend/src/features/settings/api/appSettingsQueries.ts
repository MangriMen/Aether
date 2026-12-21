import type { Accessor } from 'solid-js';

import { useMutation, useQueryClient } from '@tanstack/solid-query';

import { showError } from '@/features/errors';
import { settingsCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';
import { logError } from '@/shared/log';
import { useSuspendingQuery } from '@/shared/query';

import type { AppSettings } from '../model/appSettings';

import { appSettingsCache, appSettingsQueries } from './appSettingsCache';

export const useAppSettings = () => useSuspendingQuery(appSettingsQueries.get);

/**
 * The settings for code above every boundary: undefined until they answer, so reading them
 * neither suspends nor throws the app. A refetch error keeps the answer.
 */
export const useAnsweredAppSettings = (): Accessor<AppSettings | undefined> => {
  const appSettings = useAppSettings();

  return () =>
    appSettings.isSuccess || appSettings.isRefetchError
      ? appSettings.data
      : undefined;
};

export const useEditAppSettings = (options?: {
  /** For changes the user did not make; a failure is for the log, not a toast. */
  silent?: boolean;
}) => {
  const queryClient = useQueryClient();
  const [{ t }] = useTranslation();

  return useMutation(() => ({
    mutationFn: settingsCommands.editAppSettings,
    onSuccess: () => appSettingsCache.invalidate.get(queryClient),
    onError: (err) => {
      if (options?.silent) {
        logError('Failed to change app settings', err);
        return;
      }

      showError({ title: t('settings.changeError'), err, t });
    },
  }));
};
