import { createMemo } from 'solid-js';

import type { Instance } from '@/features/instance';

import {
  getShownKeys,
  isGroupHeader,
  type GridItem,
} from '../model/instanceOrder';
import { HERO_PLACE, type SelectionPlace } from '../model/selection';

/** The cards in sight and the block, in the order of the screen. */
export const useSelectionPlaces = (
  hero: () => Instance | undefined,
  /** What the search and the filters leave, the instance of the block included. */
  foundIds: () => ReadonlySet<string>,
  items: () => readonly GridItem[],
  listedIds: () => ReadonlySet<string>,
  collapsedKeys: () => ReadonlySet<string>,
) =>
  createMemo((): SelectionPlace[] => {
    const shownKeys = getShownKeys(items(), listedIds(), collapsedKeys());
    const cards = items().flatMap((item) =>
      !isGroupHeader(item) && shownKeys.has(item.key)
        ? [{ place: item.key, instance: item.instance }]
        : [],
    );
    const block = hero();

    // The block stays over a search that has not found it: then it counts as hidden.
    return block && foundIds().has(block.id)
      ? [{ place: HERO_PLACE, instance: block }, ...cards]
      : cards;
  });
