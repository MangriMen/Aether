import type {
  ContentCategoryPick,
  ContentFilterLock,
  ContentFilters,
  ContentFiltersLock,
  ContentSearchCapabilities,
  ContentSearchParams,
} from '@/features/content';

import {
  isContentEnvironment,
  nonEmpty,
  sortCategories,
  sortFilterValues,
} from '@/features/content';
import { isModLoader } from '@/features/minecraft';

import { isFiltersEqual } from './isFiltersEqual';

/** A group of the panel: what of the filters it picks. */
export type FilterGroupRef =
  | { kind: 'gameVersions' | 'loaders' | 'environments' | 'openSource' }
  | { kind: 'categories'; group: string };

/** The one value of a group that is just a switch. */
export const OPEN_SOURCE_VALUE = 'true';

/** What the instance gives for the group, locked or not. */
export const groupLock = (
  { kind }: FilterGroupRef,
  lock: ContentFiltersLock | undefined,
): ContentFilterLock | undefined => {
  if (kind === 'gameVersions') {
    return lock?.gameVersion;
  }

  return kind === 'loaders' ? lock?.loader : undefined;
};

/** Whether the group is held at what the instance gives. */
export const isGroupLocked = (
  ref: FilterGroupRef,
  lock: ContentFiltersLock | undefined,
): boolean => Boolean(groupLock(ref, lock)?.isLocked);

const GAME_VERSIONS = { kind: 'gameVersions' } as const;
const LOADERS = { kind: 'loaders' } as const;

/**
 * Takes the lock off a group, or puts it back. What the instance gave stays picked once the
 * lock is off, so that the search does not change. Only the groups an instance gives have one.
 */
export const setGroupLock = (
  ref: FilterGroupRef,
  isLocked: boolean,
  lock: ContentFiltersLock | undefined,
): Partial<ContentFilters> => {
  const unlocked = isLocked ? undefined : true;
  const value = isLocked ? undefined : groupLock(ref, lock)?.value;
  // Vanilla is the search without a loader: there is nothing to keep picked.
  const picked =
    value === undefined || value === 'vanilla' ? undefined : [value];

  return ref.kind === 'loaders'
    ? { loaders: picked, unlockedLoader: unlocked }
    : { gameVersions: picked, unlockedGameVersion: unlocked };
};

export const selectedValues = (
  filters: ContentFilters,
  ref: FilterGroupRef,
): string[] => {
  switch (ref.kind) {
    case 'categories':
      return (filters.categories ?? [])
        .filter((pick) => pick.group === ref.group)
        .map((pick) => pick.id);
    case 'openSource':
      return filters.openSource ? [OPEN_SOURCE_VALUE] : [];
    default:
      return filters[ref.kind] ?? [];
  }
};

/** The change that picks the value, or takes a picked one back. */
export const toggleFilter = (
  filters: ContentFilters,
  ref: FilterGroupRef,
  value: string,
  /** The group takes one value: a new one replaces it. */
  isSingle = false,
): Partial<ContentFilters> => {
  const selected = selectedValues(filters, ref);
  const isSelected = selected.includes(value);

  if (ref.kind === 'openSource') {
    return { openSource: isSelected ? undefined : true };
  }

  if (ref.kind === 'categories') {
    const others = (filters.categories ?? []).filter(
      (pick) => pick.group !== ref.group || pick.id !== value,
    );

    return {
      categories: nonEmpty(
        sortCategories(
          isSelected ? others : [...others, { group: ref.group, id: value }],
        ),
      ),
    };
  }

  const kept = isSingle ? [] : selected.filter((other) => other !== value);
  const values = nonEmpty(
    sortFilterValues(isSelected ? kept : [...kept, value]),
  );

  return ref.kind === 'environments'
    ? { environments: values?.filter(isContentEnvironment) }
    : { [ref.kind]: values };
};

const offeredCategories = (
  picks: ContentCategoryPick[],
  { categoryGroups }: ContentSearchCapabilities,
): ContentCategoryPick[] =>
  picks.filter((pick) =>
    categoryGroups.some(
      (group) =>
        group.id === pick.group &&
        group.categories.some((category) => category.id === pick.id),
    ),
  );

/**
 * The filters without what the source cannot do. Unchanged while that is not known: the search
 * does not wait to hear it. What the instance gives stays as it is.
 */
export const applyCapabilities = (
  filters: ContentFilters,
  capabilities: ContentSearchCapabilities | undefined,
  lock: ContentFiltersLock | undefined,
): ContentFilters => {
  // With part of the answer missing, "cannot" may mean "could not tell just now": a plugin that
  // failed answers as the oldest one. Nothing is taken from the picks on such a word.
  if (!capabilities || capabilities.categoriesUnavailable) {
    return filters;
  }

  const next: ContentFilters = { ...filters };

  if (!capabilities.gameVersions && !isGroupLocked(GAME_VERSIONS, lock)) {
    next.gameVersions = undefined;
  }

  if (!isGroupLocked(LOADERS, lock)) {
    if (capabilities.loaders === 'none') {
      next.loaders = undefined;
    } else if (capabilities.loaders === 'one' && filters.loaders) {
      next.loaders = nonEmpty(sortFilterValues(filters.loaders).slice(0, 1));
    }
  }

  if (filters.categories) {
    next.categories = nonEmpty(
      offeredCategories(filters.categories, capabilities),
    );
  }

  if (!capabilities.environments) {
    next.environments = undefined;
  }

  if (!capabilities.openSource) {
    next.openSource = undefined;
  }

  if (filters.sort && !capabilities.sorts.includes(filters.sort)) {
    next.sort = undefined;
  }

  // Another search starts from its first page, and at once, not after the address is corrected.
  if (!isFiltersEqual(filters, next)) {
    next.page = undefined;
  }

  return next;
};

/** How many values the user has picked: what the instance gives does not count. */
export const countPicked = (
  filters: ContentFilters,
  lock: ContentFiltersLock | undefined,
): number =>
  (isGroupLocked(GAME_VERSIONS, lock)
    ? 0
    : (filters.gameVersions?.length ?? 0)) +
  (isGroupLocked(LOADERS, lock) ? 0 : (filters.loaders?.length ?? 0)) +
  (filters.categories?.length ?? 0) +
  (filters.environments?.length ?? 0) +
  (filters.openSource ? 1 : 0);

/** Takes back every pick; the order and the query are not filters. */
export const resetFilters = (
  lock: ContentFiltersLock | undefined,
): Partial<ContentFilters> => ({
  ...(!isGroupLocked(GAME_VERSIONS, lock) && { gameVersions: undefined }),
  ...(!isGroupLocked(LOADERS, lock) && { loaders: undefined }),
  categories: undefined,
  environments: undefined,
  openSource: undefined,
});

/** The filters as the search takes them: one group of names for each group of categories. */
export const toSearchFilters = (
  filters: ContentFilters,
): Pick<
  ContentSearchParams,
  | 'gameVersions'
  | 'loaders'
  | 'categoryGroups'
  | 'environments'
  | 'openSource'
  | 'sort'
> => {
  const groups = new Map<string, string[]>();

  for (const { group, id } of sortCategories(filters.categories ?? [])) {
    groups.set(group, [...(groups.get(group) ?? []), id]);
  }

  return {
    gameVersions: nonEmpty(sortFilterValues(filters.gameVersions ?? [])),
    loaders: nonEmpty(
      sortFilterValues((filters.loaders ?? []).filter(isModLoader)),
    ),
    categoryGroups: nonEmpty([...groups.values()]),
    environments: nonEmpty(sortFilterValues(filters.environments ?? [])),
    openSource: filters.openSource,
    sort: filters.sort,
  };
};
