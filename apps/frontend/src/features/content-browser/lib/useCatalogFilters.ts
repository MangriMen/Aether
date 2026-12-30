import { createEffect, createMemo, untrack, type Accessor } from 'solid-js';

import type {
  ContentFilters,
  ContentFiltersLock,
  ContentSearchCapabilitiesParams,
  FiltersChangeOptions,
} from '@/features/content';

import { useSearchCapabilities } from '@/features/content';
import { applyCapabilities, isFiltersEqual } from '@/features/content-filters';

const FILTER_KEYS = [
  'gameVersions',
  'loaders',
  'categories',
  'environments',
  'openSource',
  'sort',
] as const satisfies readonly (keyof ContentFilters)[];

/**
 * The filters as the source takes them. Picks it turns out not to have are also taken out of
 * the address.
 */
export const useCatalogFilters = ({
  filters,
  lock,
  source,
  update,
}: {
  filters: Accessor<ContentFilters | undefined>;
  lock: Accessor<ContentFiltersLock | undefined>;
  source: Accessor<ContentSearchCapabilitiesParams | undefined>;
  update: (
    updates: Partial<ContentFilters>,
    options?: FiltersChangeOptions,
  ) => void;
}) => {
  const capabilities = useSearchCapabilities(source);

  const applied = createMemo(
    () => applyCapabilities(filters() ?? {}, capabilities.data(), lock()),
    { equals: isFiltersEqual },
  );

  // What of the picks is to be changed to what the source can take.
  const corrections = (): Partial<ContentFilters> | undefined => {
    const current = filters();
    const next = applied();

    if (!current) {
      return;
    }

    const changed = FILTER_KEYS.filter(
      (key) => !isFiltersEqual({ [key]: current[key] }, { [key]: next[key] }),
    );

    return changed.length > 0
      ? Object.fromEntries(changed.map((key) => [key, next[key]]))
      : undefined;
  };

  createEffect(corrections, (updates) => {
    if (updates) {
      // Over the current entry: going back to it would only be corrected again.
      untrack(() => update(updates, { replace: true }));
    }
  });

  return { capabilities, applied };
};
