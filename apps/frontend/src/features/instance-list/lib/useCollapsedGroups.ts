import { createEffect, createMemo, untrack } from 'solid-js';

import { createCollapsedPreference } from '../model/collapsedGroupsStore';
import { getGroupKeysOf, type GridItem } from '../model/instanceOrder';

const NONE: ReadonlySet<string> = new Set();

/** Which groups of the list are collapsed. */
export const useCollapsedGroups = (
  items: () => readonly GridItem[],
  /** What is found is to be seen: nothing is collapsed then, and the choice is kept. */
  isSearching: () => boolean,
  /** The instances that have just appeared. */
  newcomerIds: () => readonly string[],
) => {
  const [stored, setStored] = createCollapsedPreference();

  const collapsedKeys = createMemo(() =>
    isSearching() ? NONE : new Set(stored()),
  );

  const toggle = (groupKey: string) => {
    setStored((keys) =>
      keys.includes(groupKey)
        ? keys.filter((key) => key !== groupKey)
        : [...keys, groupKey],
    );
  };

  // A new instance is to be seen: its groups open.
  createEffect(
    () => newcomerIds(),
    (ids) => {
      // Only at their appearance: what moves between the groups later is no newcomer.
      untrack(() => {
        const opened = getGroupKeysOf(items(), ids);

        if (opened.size > 0) {
          setStored((keys) => keys.filter((key) => !opened.has(key)));
        }
      });
    },
  );

  return { collapsedKeys, toggle };
};
