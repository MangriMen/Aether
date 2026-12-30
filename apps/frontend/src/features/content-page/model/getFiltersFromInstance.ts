import type { ContentFilters, ContentFiltersLock } from '@/features/content';
import type { Instance } from '@/features/instance';

export const getFiltersFromInstance = (
  instance?: Instance,
  { unlockedGameVersion, unlockedLoader }: ContentFilters = {},
): { filters?: ContentFilters; filtersLock?: ContentFiltersLock } => {
  if (!instance) {
    return { filters: undefined, filtersLock: undefined };
  }

  return {
    // An unlocked filter has only what is picked in it: with nothing picked it is "any".
    filters: {
      ...(!unlockedGameVersion && { gameVersions: [instance.gameVersion] }),
      ...(!unlockedLoader && { loaders: [instance.loader] }),
    },
    filtersLock: {
      gameVersion: {
        value: instance.gameVersion,
        isLocked: !unlockedGameVersion,
      },
      loader: { value: instance.loader, isLocked: !unlockedLoader },
    },
  };
};
