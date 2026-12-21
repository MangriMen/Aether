import { useMutation, useQueryClient } from '@tanstack/solid-query';

import { showError } from '@/features/errors';
import { settingsCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';
import { logError } from '@/shared/log';
import { useSuspendingQuery } from '@/shared/query';

import { appSettingsCache, appSettingsQueries } from './appSettingsCache';

export const useAppSettings = () => useSuspendingQuery(appSettingsQueries.get);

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
