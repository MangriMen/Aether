import { createMemo, type Accessor } from 'solid-js';

import type {
  ContentFilters,
  ContentFiltersLock,
  ContentSearchCapabilitiesParams,
  ContentSearchParams,
  FiltersChangeOptions,
} from '@/features/content';

import {
  contentSearchParamsToContentSearchParamsDto,
  useSearchContent,
} from '@/features/content';
import { toSearchFilters } from '@/features/content-filters';

import { useCatalogFilters } from './useCatalogFilters';

export type CatalogSearch = {
  /** Unset while there is nothing to ask of. */
  source: Accessor<ContentSearchCapabilitiesParams | undefined>;
  filters: Accessor<ContentFilters | undefined>;
  lock: Accessor<ContentFiltersLock | undefined>;
  pageSize: Accessor<number>;
  query: Accessor<string>;
  update: (
    updates: Partial<ContentFilters>,
    options?: FiltersChangeOptions,
  ) => void;
};

/** The search of the catalog: what the source can do, what is asked of it and what it answered. */
export const useCatalogSearch = ({
  source,
  filters,
  lock,
  pageSize,
  query,
  update,
}: CatalogSearch) => {
  const { capabilities, applied } = useCatalogFilters({
    filters,
    lock,
    source,
    update,
  });

  const params = createMemo((): ContentSearchParams | undefined => {
    const current = source();

    if (!current) {
      return;
    }

    const picked = applied();

    return {
      ...current,
      page: picked.page ?? 1,
      pageSize: pageSize(),
      query: query(),
      ...toSearchFilters(picked),
    };
  });

  const content = useSearchContent(() => {
    const current = params();

    return current && contentSearchParamsToContentSearchParamsDto(current);
  });

  // The last known count: without it the pagination would turn into a skeleton on every page.
  // It is of one search: a new one that failed has no pages.
  const pages = createMemo<{ search: string; count: number | undefined }>(
    (previous) => {
      const search = JSON.stringify({ ...params(), page: 0 });
      const count = content.data()?.pageCount;

      if (count !== undefined) {
        return { search, count };
      }

      if (content.isFailed() && previous?.search !== search) {
        return { search, count: undefined };
      }

      return previous ?? { search, count: undefined };
    },
  );

  return {
    capabilities,
    applied,
    content,
    pageCount: () => pages().count,
  };
};
