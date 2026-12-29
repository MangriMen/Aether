import { createMemo } from 'solid-js';

import {
  countByGroup,
  listVersions,
  type FilterGroup,
  type FilterTarget,
  type InstanceFilters,
} from '../model/instanceFilter';

/** What the lists of the filters offer, and how many each value would leave. */
export const useFilterOptions = (
  source: {
    readonly targets: readonly FilterTarget[];
    readonly filters: InstanceFilters;
    readonly query: string;
  },
  anyValue: string,
) => {
  const counts = (group: FilterGroup) => {
    // Lazy: only an open list reads them, typing in the search does not.
    const counted = createMemo(
      () =>
        countByGroup(
          source.targets,
          source.filters,
          source.query,
          Date.now(),
          group,
        ),
      { lazy: true },
    );

    return (value: string) =>
      value === anyValue ? counted().any : (counted().byValue[value] ?? 0);
  };

  // The same array while the versions are the same: a new one rebuilds an open list.
  const versionOptions = createMemo(
    () => listVersions(source.targets, source.filters.versions),
    {
      equals: (previous, next) => previous.join('\n') === next.join('\n'),
    },
  );

  return {
    loaderCount: counts('loader'),
    versionCount: counts('versions'),
    stateCount: counts('states'),
    playedCount: counts('played'),
    versionOptions,
  };
};
