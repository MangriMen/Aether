import { createEffect, createMemo, createSignal, untrack } from 'solid-js';

import {
  useRunningInstancesContext,
  type useBrokenInstances,
  type useInstances,
} from '@/features/instance';

import {
  brokenTarget,
  hasFilters,
  instanceTarget,
  matchesFilters,
  NO_FILTERS,
  type FilterTarget,
} from '../model/instanceFilter';
import {
  createFiltersPreference,
  searchQuery,
  setSearchQuery,
  takeNewcomers,
} from '../model/instanceFilterStore';
import { getListMode } from '../model/listMode';
import { useHeldIds } from './useHeldIds';

/** Which of the instances the search and the filters leave on the page. */
export const useInstanceFiltering = (
  instances: ReturnType<typeof useInstances>,
  brokenInstances: ReturnType<typeof useBrokenInstances>,
) => {
  const [, { get }] = useRunningInstancesContext();

  const [filters, setFilters] = createFiltersPreference();

  const targets = createMemo((): FilterTarget[] => [
    ...(instances.data() ?? []).map((instance) =>
      instanceTarget(instance, get(instance.id)),
    ),
    ...(brokenInstances.data() ?? []).map(brokenTarget),
  ]);

  // Once is enough: a retry of a failed list loads again, and the bar is not to blink.
  const hasAnswered = createMemo<boolean>(
    (had) =>
      had === true || (!instances.isLoading() && !brokenInstances.isLoading()),
  );

  const isComplete = () => !!instances.data() && !!brokenInstances.data();

  const mode = createMemo(() =>
    getListMode({
      hasAnswered: hasAnswered(),
      isComplete: isComplete(),
      count: targets().length,
    }),
  );

  // Without the bar nothing is filtered: there would be no way to see what hides an instance.
  const hasBar = () => mode() === 'many';

  const appliedFilters = () => (hasBar() ? filters() : NO_FILTERS);
  const appliedQuery = () => (hasBar() ? searchQuery() : '');

  const isSearching = () =>
    appliedQuery() !== '' || hasFilters(appliedFilters());

  // A card stays while its menu or dialog is open: both are inside it.
  const { isHeld, holdMenu, holdDialog } = useHeldIds();

  const shownIds = createMemo(
    () => {
      const now = Date.now();

      return new Set(
        targets()
          .filter(
            (target) =>
              isHeld(target.id) ||
              matchesFilters(target, appliedFilters(), appliedQuery(), now),
          )
          .map(({ id }) => id),
      );
    },
    // A typed letter that leaves the same cards changes nothing.
    {
      equals: (previous, next) =>
        previous.size === next.size &&
        [...next].every((id) => previous.has(id)),
    },
  );

  const reset = () => {
    setFilters(NO_FILTERS);
    setSearchQuery('');
  };

  const [newcomerIds, setNewcomerIds] = createSignal<readonly string[]>([]);

  // A new instance that the search or the filters would hide clears them, so it is seen.
  createEffect(
    () => (instances.data() ? targets() : undefined),
    (current) => {
      // What hides is only looked at: a change of it is no newcomer.
      untrack(() => {
        const newcomers = current ? takeNewcomers(current) : [];

        if (newcomers.length === 0) {
          return;
        }

        const now = Date.now();

        if (
          newcomers.some(
            (target) => !matchesFilters(target, filters(), searchQuery(), now),
          )
        ) {
          reset();
        }

        setNewcomerIds(newcomers.map(({ id }) => id));
      });
    },
  );

  return {
    targets,
    filters,
    setFilters,
    mode,
    /** Whether both lists have their instances. */
    isComplete,
    hasBar,
    isSearching,
    shownIds,
    newcomerIds,
    reset,
    /** Whether the card has its menu or its dialog open: it is not to be hidden then. */
    isHeld,
    holdMenu,
    holdDialog,
  };
};
