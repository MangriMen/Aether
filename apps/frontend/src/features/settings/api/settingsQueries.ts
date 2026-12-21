import {
  useMutation,
  useQueryClient,
  type QueryClient,
} from '@tanstack/solid-query';

import { showError } from '@/features/errors';
import { settingsCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';
import { useQuery, useSuspendingQuery } from '@/shared/query';
import { showToast } from '@/shared/ui-kit';

import { settingsCache, settingsQueries } from './settingsCache';

export const useSettings = () => useQuery(settingsQueries.get);

/** How much disk the launcher folders take, by what they hold. */
export const useStorageUsage = () =>
  useSuspendingQuery(settingsQueries.storageUsage);

/** How much each cache takes. */
export const useCacheUsage = () =>
  useSuspendingQuery(settingsQueries.cacheUsage);

/** Whether clearing the caches is refused now: the app is busy with something that uses them. */
export const useCacheBusy = () => useSuspendingQuery(settingsQueries.cacheBusy);

/**
 * The amount of RAM, `null` until it is known. A status with no boundary of its own: read it
 * as `useSuspendingQuery` says for such a status.
 */
export const useMaxRam = () =>
  useSuspendingQuery(() => ({
    ...settingsQueries.maxRam(),
    initialData: null,
    initialDataUpdatedAt: 0,
  }));

/**
 * The font families installed on the system, by name; none until they are listed. Read it as
 * `useMaxRam`.
 */
export const useSystemFonts = () =>
  useSuspendingQuery(() => ({
    ...settingsQueries.systemFonts(),
    initialData: [] as string[],
    initialDataUpdatedAt: 0,
  }));

/**
 * Choose (or, with `null`, drop the choice of) the provider serving a platform.
 * The edit command carries the rest of the settings too, so they are sent back as they are —
 * read just before the write, as the cached copy may be older than another edit.
 */
export const useSetPlatformProvider = () => {
  const edit = useEditSettings();

  return useMutation(() => ({
    mutationFn: async (platformProvider: {
      platform: string;
      providerId: string | null;
    }) => {
      const current = await settingsCommands.get();

      return edit.mutate({
        maxConcurrentDownloads: current.maxConcurrentDownloads,
        platformProvider,
      });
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

const useEditSettings = () => {
  const queryClient = useQueryClient();
  const [{ t }] = useTranslation();

  return useMutation(() => ({
    mutationFn: settingsCommands.edit,
    onSuccess: (data) => {
      settingsCache.set(queryClient, data);
    },
    onError: (err) => {
      showError({
        title: t('settings.changeError'),
        err,
        t,
      });
    },
  }));
};
