import { createEffect, createMemo, createSignal, untrack } from 'solid-js';

import { debounce } from '@/shared/utils';

import { SEARCH_DEBOUNCE_MS } from '../model/constants';
import {
  createLineFilter,
  type LineFilter,
  type LogLevel,
} from '../model/logLines';

/**
 * The chosen levels and search text, and the filter they make. `lineFilter` follows every
 * key; `searchFilter` follows it after a pause, for work that must not start at each key,
 * such as a search through a large log.
 */
export const createLogFilter = () => {
  const [levels, setLevels] = createSignal<LogLevel[]>([]);
  const [query, setQuery] = createSignal('');

  const lineFilter = createMemo(() =>
    createLineFilter(new Set(levels()), query()),
  );

  // Boxed: a function as the initial value would make a derived signal, and as a value
  // to set it would be called as an updater.
  const [searchFilterBox, setSearchFilterBox] = createSignal<{
    filter: LineFilter | undefined;
  }>({ filter: untrack(lineFilter) });
  const searchFilter = () => searchFilterBox().filter;
  const updateSearchFilter = debounce((filter: LineFilter | undefined) => {
    setSearchFilterBox({ filter });
  }, SEARCH_DEBOUNCE_MS);

  createEffect(lineFilter, (filter) => updateSearchFilter(filter), {
    defer: true,
  });

  return { levels, setLevels, query, setQuery, lineFilter, searchFilter };
};
