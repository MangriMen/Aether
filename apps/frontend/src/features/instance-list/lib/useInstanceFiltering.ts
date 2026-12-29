import { createEffect, createMemo, createSignal, untrack } from 'solid-js';

import {
  useRunningInstancesContext,
  type useBrokenInstances,
  type useInstances,
} from '@/features/instance';

import {
  brokenTarget,
  instanceTarget,
  matchesFilters,
  NO_FILTERS,
  type FilterTarget,
} from '../model/instanceFilter';
import {
  createFiltersPreference,
  hasHiddenNewcomer,
  searchQuery,
  setSearchQuery,
} from '../model/instanceFilterStore';

/** With this many or fewer all are in sight, and there is nothing to search among. */
export const FEW_INSTANCES = 3;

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

  // Without the bar nothing is filtered: there would be no way to see what hides an instance.
  const hasBar = () => hasAnswered() && targets().length > FEW_INSTANCES;

  const appliedFilters = () => (hasBar() ? filters() : NO_FILTERS);
  const appliedQuery = () => (hasBar() ? searchQuery() : '');

  // A card stays while its menu or dialog is open: both are inside it. Apart, as the menu
  // closes after it has opened the dialog.
  const [menuId, setMenuId] = createSignal<string>();
  const [dialogId, setDialogId] = createSignal<string>();

  const hold = (setHeld: typeof setMenuId, id: string) => (isOpen: boolean) => {
    setHeld((held) => {
      if (isOpen) {
        return id;
      }

      return held === id ? undefined : held;
    });
  };

  const shownIds = createMemo(
    () => {
      const now = Date.now();

      return new Set(
        targets()
          .filter(
            (target) =>
              target.id === menuId() ||
              target.id === dialogId() ||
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

  // A new instance that the search or the filters would hide clears them, so it is seen.
  createEffect(
    () => (instances.data() ? targets() : undefined),
    (current) => {
      // What hides is only looked at: a change of it is no newcomer.
      untrack(() => {
        if (
          current &&
          hasHiddenNewcomer(current, filters(), searchQuery(), Date.now())
        ) {
          reset();
        }
      });
    },
  );

  return {
    targets,
    filters,
    setFilters,
    hasBar,
    shownIds,
    reset,
    /** Whether the card has its menu or its dialog open: it is not to be hidden then. */
    isHeld: (id: string) => id === menuId() || id === dialogId(),
    holdMenu: (id: string) => hold(setMenuId, id),
    holdDialog: (id: string) => hold(setDialogId, id),
  };
};
