import {
  isBrokenItem,
  type BrokenInstance,
  type Instance,
} from '@/features/instance';

export type SelectableInstance = Instance | BrokenInstance;

/** A card on the screen, or the block at the top; one instance may have several. */
export type SelectionPlace = { place: string; instance: SelectableInstance };

/** The place of the block at the top of the page. */
export const HERO_PLACE = 'hero';

/** With `created`: a new instance may get the id of a removed one, and is not to be selected. */
export const getSelectionKey = (instance: SelectableInstance): string =>
  isBrokenItem(instance)
    ? `broken:${instance.id}`
    : `${instance.id}/${instance.created}`;

export const toggleKey = (
  selected: ReadonlySet<string>,
  key: string,
): ReadonlySet<string> => {
  const next = new Set(selected);

  if (!next.delete(key)) {
    next.add(key);
  }

  return next;
};

export const addInstances = (
  selected: ReadonlySet<string>,
  instances: readonly SelectableInstance[],
): ReadonlySet<string> =>
  new Set([...selected, ...instances.map(getSelectionKey)]);

/** The same set while all of it is still there. */
export const keepKnown = (
  selected: ReadonlySet<string>,
  known: ReadonlySet<string>,
): ReadonlySet<string> => {
  const kept = [...selected].filter((key) => known.has(key));

  return kept.length === selected.size ? selected : new Set(kept);
};

/** The instances on the screen, each one once. */
export const getInstancesOf = (
  places: readonly SelectionPlace[],
): SelectableInstance[] => [
  ...new Map(
    places.map(({ instance }) => [getSelectionKey(instance), instance]),
  ).values(),
];

/**
 * Where the focus may go after a removal, the nearest first: the places from the first removed
 * one on, then those before it. The block is none of them: it gets another instance.
 */
export const getPlacesAround = (
  places: readonly SelectionPlace[],
  removedIds: ReadonlySet<string>,
): SelectionPlace[] => {
  const cards = places.filter(({ place }) => place !== HERO_PLACE);
  const first = cards.findIndex(({ instance }) => removedIds.has(instance.id));

  return first < 0
    ? []
    : [...cards.slice(first), ...cards.slice(0, first).reverse()];
};

/**
 * What a range from one place to another takes, by the order on the screen; only the end of it
 * when the start is not on the screen. A damaged one is taken by hand alone: only as the end.
 */
export const getRange = (
  places: readonly SelectionPlace[],
  from: string | undefined,
  to: SelectionPlace,
): SelectableInstance[] => {
  const start = places.findIndex(({ place }) => place === from);
  const end = places.findIndex(({ place }) => place === to.place);

  if (start < 0 || end < 0) {
    return [to.instance];
  }

  return places
    .slice(Math.min(start, end), Math.max(start, end) + 1)
    .filter(
      ({ place, instance }) => place === to.place || !isBrokenItem(instance),
    )
    .map(({ instance }) => instance);
};
