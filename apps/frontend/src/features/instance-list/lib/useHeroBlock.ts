import { createMemo } from 'solid-js';

import type { useInstances, usePinnedInstanceId } from '@/features/instance';

import type { Arrangement, StampOf } from '../model/instanceOrder';
import type { useInstanceFiltering } from './useInstanceFiltering';

import { useHeroInstance } from './useHeroInstance';

/**
 * The block at the top of the page, with the pinned instance or the last one, and what the list
 * leaves to it.
 */
export const useHeroBlock = (
  instances: ReturnType<typeof useInstances>,
  filtering: ReturnType<typeof useInstanceFiltering>,
  arrangement: () => Arrangement,
  stampOf: StampOf,
  pinned: ReturnType<typeof usePinnedInstanceId>,
) => {
  // Not before the pin has answered, or the block would change its instance on screen. Once is
  // enough: a failed read is retried later, and the block is not to go away for it.
  const isPinKnown = createMemo<boolean>(
    (was) => was === true || !pinned.isLoading(),
  );

  // Not before both lists have answered: the block is another one for a few than for many.
  const hasBlock = () =>
    isPinKnown() && (filtering.mode() === 'few' || filtering.mode() === 'many');

  const { hero, holdMenu, holdDialog } = useHeroInstance(
    instances,
    stampOf,
    hasBlock,
    pinned.data,
  );

  const shown = createMemo(() => (hasBlock() ? hero() : undefined));

  // Apart, so that a menu of another card does not count the list anew.
  const isCardHeld = createMemo(() => {
    const id = shown()?.id;
    return !!id && filtering.isHeld(id);
  });

  // In the usual list the instance of the block would only be there twice. It is hidden and not
  // removed, so it comes back with no wait once the list is another one.
  const listedIds = createMemo((): ReadonlySet<string> => {
    const id = shown()?.id;
    const all = filtering.shownIds();
    const isUsual =
      !filtering.isSearching() &&
      arrangement().order === 'recent' &&
      arrangement().grouping === 'none';

    if (!id || !isUsual || isCardHeld()) {
      return all;
    }

    const rest = new Set(all);
    rest.delete(id);
    return rest;
  });

  let element: HTMLElement | undefined;

  return {
    hero: shown,
    listedIds,
    holdMenu,
    holdDialog,
    setElement: (block: HTMLElement) => (element = block),
    /** Scrolls back to where the block has just gone out of sight. */
    scrollBackTo: (scroller: HTMLElement | undefined) => {
      // With the gap under it: a shorter way would leave its edge above the sticky bar.
      const depth = element
        ? element.offsetHeight +
          (parseFloat(getComputedStyle(element).marginBottom) || 0)
        : 0;

      if (scroller && scroller.scrollTop > depth) {
        scroller.scrollTop = depth;
      }
    },
  };
};
