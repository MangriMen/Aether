import { createMemo } from 'solid-js';

import type { useInstances } from '@/features/instance';

import type { Arrangement } from '../model/instanceOrder';
import type { useInstanceFiltering } from './useInstanceFiltering';

import { hasFilters } from '../model/instanceFilter';
import { searchQuery } from '../model/instanceFilterStore';
import { useHeroInstance } from './useHeroInstance';

/** The block of the last instance on the page, and what the list leaves to it. */
export const useHeroBlock = (
  instances: ReturnType<typeof useInstances>,
  filtering: ReturnType<typeof useInstanceFiltering>,
  arrangement: () => Arrangement,
  stampOf: Parameters<typeof useHeroInstance>[1],
) => {
  const { hero, holdMenu, holdDialog } = useHeroInstance(instances, stampOf);

  // With few instances the page is another one.
  const shown = createMemo(() => (filtering.hasBar() ? hero() : undefined));

  const isSearching = () =>
    searchQuery() !== '' || hasFilters(filtering.filters());

  // In the usual list the instance of the block would only be there twice. It is hidden and not
  // removed, so it comes back with no wait once the list is another one.
  const listedIds = createMemo((): ReadonlySet<string> => {
    const id = shown()?.id;
    const all = filtering.shownIds();
    const isUsual =
      !isSearching() &&
      arrangement().order === 'recent' &&
      arrangement().grouping === 'none';

    if (!id || !isUsual || filtering.isHeld(id)) {
      return all;
    }

    return new Set([...all].filter((other) => other !== id));
  });

  return {
    hero: shown,
    listedIds,
    isSearching,
    holdMenu,
    holdDialog,
  };
};
