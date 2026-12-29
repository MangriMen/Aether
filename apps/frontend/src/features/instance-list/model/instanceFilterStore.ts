import { makePersisted } from '@solid-primitives/storage';
import { createRoot, createSignal } from 'solid-js';

import { isModLoader } from '@/features/minecraft';

import {
  matchesFilters,
  NO_FILTERS,
  PLAYED_FILTERS,
  STATE_FILTERS,
  type FilterTarget,
  type InstanceFilters,
  type PlayedFilter,
  type StateFilter,
} from './instanceFilter';

export const FILTERS_STORAGE_KEY = 'aether:instance-list-filters';

const isOneOf = <T extends string>(
  values: readonly T[],
  value: unknown,
): value is T => values.includes(value as T);

/** What is stored may be of an older launcher or edited by hand: unknown values are dropped. */
export const parseFilters = (stored: string): InstanceFilters => {
  let data: unknown;

  try {
    data = JSON.parse(stored);
  } catch {
    return NO_FILTERS;
  }

  const { loader, versions, states, played } = (data ?? {}) as Record<
    string,
    unknown
  >;

  return {
    loader: isModLoader(loader) ? loader : null,
    versions: Array.isArray(versions)
      ? versions.filter((value): value is string => typeof value === 'string')
      : [],
    states: Array.isArray(states)
      ? states.filter((value): value is StateFilter =>
          isOneOf(STATE_FILTERS, value),
        )
      : [],
    played: isOneOf<PlayedFilter>(PLAYED_FILTERS, played) ? played : null,
  };
};

/** The chosen filters, kept between the runs of the launcher. */
export const createFiltersPreference = () =>
  makePersisted(createSignal<InstanceFilters>(NO_FILTERS), {
    name: FILTERS_STORAGE_KEY,
    deserialize: parseFilters,
  });

// Outside of the page: the search stays while the launcher runs, and no longer.
export const [searchQuery, setSearchQuery] = createRoot(() => createSignal(''));

let seenIds: Set<string> | undefined;

/**
 * Whether an instance appeared since the last look that the search and the filters would hide.
 * The first look only remembers what there is.
 */
export const hasHiddenNewcomer = (
  targets: readonly FilterTarget[],
  filters: InstanceFilters,
  query: string,
  now: number,
): boolean => {
  const before = seenIds;
  seenIds = new Set(targets.map(({ id }) => id));

  return (
    before !== undefined &&
    targets.some(
      (target) =>
        !before.has(target.id) &&
        // A damaged one is not new: its list may answer later than the other one.
        target.loader !== undefined &&
        !matchesFilters(target, filters, query, now),
    )
  );
};

/** For tests: forgets what lives as long as the launcher does. */
export const resetInstanceFilterSession = () => {
  setSearchQuery('');
  seenIds = undefined;
};
