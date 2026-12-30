import type {
  ContentCategoryPick,
  ContentFilters,
  ContentFiltersLock,
  ContentSearchCapabilities,
  ContentSearchParams,
} from '@/features/content';

import {
  isContentEnvironment,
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

const nonEmpty = <T>(list: T[]): T[] | undefined =>
  list.length > 0 ? list : undefined;

/** Whether the group shows what the instance gives, which cannot be changed. */
export const isGroupLocked = (
  { kind }: FilterGroupRef,
  lock: ContentFiltersLock | undefined,
): boolean =>
  (kind === 'gameVersions' && Boolean(lock?.gameVersion)) ||
  (kind === 'loaders' && Boolean(lock?.loader));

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

  if (!capabilities.gameVersions && !lock?.gameVersion) {
    next.gameVersions = undefined;
  }

  if (!lock?.loader) {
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
  (lock?.gameVersion ? 0 : (filters.gameVersions?.length ?? 0)) +
  (lock?.loader ? 0 : (filters.loaders?.length ?? 0)) +
  (filters.categories?.length ?? 0) +
  (filters.environments?.length ?? 0) +
  (filters.openSource ? 1 : 0);

/** Takes back every pick; the order and the query are not filters. */
export const resetFilters = (
  lock: ContentFiltersLock | undefined,
): Partial<ContentFilters> => ({
  ...(!lock?.gameVersion && { gameVersions: undefined }),
  ...(!lock?.loader && { loaders: undefined }),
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
