import type {
  ContentFilters,
  ContentFiltersLock,
  ContentPageSearchParams,
} from '@/features/content';

import { unlockedPicks } from '@/features/content';

export const getFiltersFromSearchParams = (
  searchParams: ContentPageSearchParams,
): {
  filters?: ContentFilters;
  filtersLock?: ContentFiltersLock;
} => {
  const { instanceId } = searchParams;

  return {
    filters: {
      page: searchParams.page,
      pageSize: searchParams.pageSize,
      query: searchParams.query,
      providerId: searchParams.providerId,
      contentType: searchParams.contentType,
      // In the catalog of an instance these two are its own, whatever the address says,
      // until their lock is taken off.
      ...(instanceId
        ? unlockedPicks(searchParams)
        : {
            gameVersions: searchParams.gameVersions,
            loaders: searchParams.loaders,
          }),
      categories: searchParams.categories,
      environments: searchParams.environments,
      openSource: searchParams.openSource,
      sort: searchParams.sort,
    },
    filtersLock: undefined,
  };
};
