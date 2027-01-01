import { getCategoryIcon } from '@/features/content';

import type { FilterGroupRef } from './catalogFilters';

export interface FilterOption {
  value: string;
  label: string;
}

/** A group of the panel as it is drawn, whatever it picks. */
export interface FilterGroup {
  /** Stays while the picks change: the group is drawn anew only for another key. */
  key: string;
  ref: FilterGroupRef;
  title: string;
  options: FilterOption[];
  selected: string[];
  isLocked: boolean;
  /** The name of what the instance gives for the group: it can be unlocked and put back. */
  instanceValue?: string;
  /** Takes one value. */
  isSingle: boolean;
  isClosedAtFirst: boolean;
  /** The values could not be listed. */
  onRetry?: () => void;
}

/** The options of a group that are picked. */
export const selectedOptions = ({
  options,
  selected,
}: Pick<FilterGroup, 'options' | 'selected'>): FilterOption[] =>
  options.filter(({ value }) => selected.includes(value));

/** Whether the group is one of categories of which at least one has an icon. */
export const hasCategoryIcons = ({
  ref,
  options,
}: Pick<FilterGroup, 'ref' | 'options'>): boolean =>
  ref.kind === 'categories' &&
  options.some(({ value }) => getCategoryIcon(value) !== undefined);

/** The groups of categories the dictionary names, by the id a source gives them. */
const CATEGORY_GROUP_KEYS = {
  categories: 'categories',
  resolutions: 'resolutions',
  features: 'features',
  'performance impact': 'performanceImpact',
  loaders: 'loaders',
} as const;

export const categoryGroupKey = (id: string) =>
  Object.hasOwn(CATEGORY_GROUP_KEYS, id)
    ? CATEGORY_GROUP_KEYS[id as keyof typeof CATEGORY_GROUP_KEYS]
    : undefined;

/** How many values of a long group are shown before the rest is asked for. */
const SHOWN_OPTIONS = 5;
export const LONG_GROUP_SIZE = 10;

/** The options a group shows: of a long one that is not opened, the first few and the picked. */
export const shownOptions = (
  { options, selected }: Pick<FilterGroup, 'options' | 'selected'>,
  isExpanded: boolean,
  search: string,
): FilterOption[] => {
  if (options.length <= LONG_GROUP_SIZE) {
    return options;
  }

  if (!isExpanded) {
    return options.filter(
      ({ value }, index) => index < SHOWN_OPTIONS || selected.includes(value),
    );
  }

  const wanted = search.trim().toLocaleLowerCase();

  return options.filter(({ label }) =>
    label.toLocaleLowerCase().includes(wanted),
  );
};
