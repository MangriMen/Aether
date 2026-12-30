import type { Instance } from './instance';

const removed = new Set<Instance['id']>();

export const markInstanceRemoved = (id: Instance['id']) => {
  removed.add(id);
};

/** A new instance may take the id of a deleted one. */
export const unmarkInstanceRemoved = (id: Instance['id']) => {
  removed.delete(id);
};

/** Deleted since the app started. */
export const wasInstanceRemoved = (id: Instance['id'] | undefined): boolean =>
  id !== undefined && removed.has(id);

/** The instance whose page or settings the address shows. */
const instanceIdOf = ({ pathname }: URL): Instance['id'] | undefined => {
  const match =
    /^\/instances\/([^/]+)(?:\/settings)?$/.exec(pathname) ??
    /^\/instance-settings\/([^/]+)$/.exec(pathname);

  return match ? decodeURIComponent(match[1]!) : undefined;
};

/** The home page with nothing over it. */
export const isHomeAddress = (url: URL): boolean =>
  url.pathname === '/' && !url.searchParams.has('modal');

/**
 * The entry to step back to from the address of a deleted instance, past all of such addresses:
 * entries cannot be taken out of the history. With `toHome` only a home page will do, and none
 * means that the current entry is to be replaced instead. Without it the step was a Back, so a
 * home page it was made from is passed too.
 */
export const findEntryToStepBackTo = (
  entries: readonly URL[],
  index: number,
  toHome: boolean,
): number | undefined => {
  const leftId = instanceIdOf(entries[index]!);

  const isGone = (url: URL) => {
    const id = instanceIdOf(url);

    return id !== undefined && (id === leftId || wasInstanceRemoved(id));
  };

  const kept = [...entries.keys()]
    .slice(0, index)
    .filter((entry) => !isGone(entries[entry]!))
    .reverse();

  if (toHome) {
    return kept.length && isHomeAddress(entries[kept[0]!]!)
      ? kept[0]
      : undefined;
  }

  const above = entries[index + 1];
  const elsewhere =
    above && isHomeAddress(above)
      ? kept.find((entry) => !isHomeAddress(entries[entry]!))
      : undefined;

  return elsewhere ?? kept[0];
};
