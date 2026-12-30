import type {
  ContentFilters,
  ContentFiltersLock,
  ContentPageSearchParams,
} from '@/features/content';

export const getFiltersFromSearchParams = (
  searchParams: ContentPageSearchParams,
): {
  filters?: ContentFilters;
  filtersLock?: ContentFiltersLock;
} => {
  return {
    filters: {
      page: searchParams.page,
      pageSize: searchParams.pageSize,
      query: searchParams.query,
      providerId: searchParams.providerId,
      contentType: searchParams.contentType,
      // In the catalog of an instance these two are its own, whatever the address says:
      // they are shown locked.
      ...(!searchParams.instanceId && {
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
