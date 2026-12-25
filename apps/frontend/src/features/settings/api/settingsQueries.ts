import {
  useMutation,
  useQueryClient,
  type QueryClient,
} from '@tanstack/solid-query';

import { showError } from '@/features/errors';
import { settingsCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';
import { useAnsweredQuery, useQuery } from '@/shared/query';
import { showToast } from '@/shared/ui-kit';

import { settingsCache, settingsQueries } from './settingsCache';

export const useSettings = () => useAnsweredQuery(settingsQueries.get);

/** How much disk the launcher folders take, by what they hold. */
export const useStorageUsage = () => useQuery(settingsQueries.storageUsage);

/** How much each cache takes. */
export const useCacheUsage = () => useQuery(settingsQueries.cacheUsage);

/** Whether clearing the caches is refused now: the app is busy with something that uses them. */
export const useCacheBusy = () => useAnsweredQuery(settingsQueries.cacheBusy);

/** The amount of RAM. */
export const useMaxRam = () => useAnsweredQuery(settingsQueries.maxRam);

/** The font families installed on the system, by name. */
export const useSystemFonts = () =>
  useAnsweredQuery(settingsQueries.systemFonts);

/** Changes only what is passed; the rest of the settings stay as stored. */
export const useEditSettings = () => {
  const queryClient = useQueryClient();
  const [{ t }] = useTranslation();

  return useMutation(() => ({
    mutationFn: settingsCommands.edit,
    onSuccess: (data) => {
      settingsCache.set(queryClient, data);
    },
    onError: (err) => {
      showError({ title: t('settings.changeError'), err, t });
    },
  }));
};

/**
 * Empty the caches the app can fetch again (content metadata, icons, modpack archives).
 * `onCleared` is for what the caller shows from them: this feature does not know those queries.
 */
export const useClearCache = (
  onCleared?: (queryClient: QueryClient) => void,
) => {
  const queryClient = useQueryClient();
  const [{ t }] = useTranslation();

  return useMutation(() => ({
    mutationFn: settingsCommands.clearCache,
    onSuccess: (outcome) => {
      if (outcome === 'busy') {
        showToast({ title: t('settings.storage.busyToast') });
      }

      void settingsCache.invalidate.cacheUsage(queryClient);
      void settingsCache.invalidate.storageUsage(queryClient);
      onCleared?.(queryClient);
    },
    onError: (err) => {
      showError({ title: t('settings.storage.clearError'), err, t });
    },
  }));
};
