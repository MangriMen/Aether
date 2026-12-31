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

/** The instance whose page, settings or content catalog the address shows. */
const instanceIdOf = ({
  pathname,
  searchParams,
}: URL): Instance['id'] | undefined => {
  if (/^\/content(\/|$)/.test(pathname)) {
    return searchParams.get('instance') ?? undefined;
  }

  const match =
    /^\/instances\/([^/]+)(?:\/settings)?$/.exec(pathname) ??
    /^\/instance-settings\/([^/]+)$/.exec(pathname);

  return match ? decodeURIComponent(match[1]!) : undefined;
};

/** The home page with nothing over it. */
export const isHomeAddress = (url: URL): boolean =>
  url.pathname === '/' && !url.searchParams.has('modal');

/**
 * Why the address is left: its instance was deleted while on screen, or Back or Forward has come
 * to the address of a deleted one.
 */
export type Leaving = 'home' | 'back' | 'forward';

/**
 * The entry to step to from the address of a deleted instance, past all of such addresses:
 * entries cannot be taken out of the history. For `home` only a home page behind will do, and
 * none means that the current entry is to be replaced instead. Otherwise the step goes on the
 * way it was going, so a home page it was made from is passed too.
 */
export const findEntryToStepTo = (
  entries: readonly URL[],
  index: number,
  leaving: Leaving,
): number | undefined => {
  const leftId = instanceIdOf(entries[index]!);

  const isGone = (url: URL) => {
    const id = instanceIdOf(url);

    return id !== undefined && (id === leftId || wasInstanceRemoved(id));
  };

  const kept = [...entries.keys()].filter((entry) => !isGone(entries[entry]!));
  const behind = kept.filter((entry) => entry < index).reverse();

  if (leaving === 'home') {
    const nearest = behind[0];

    return nearest !== undefined && isHomeAddress(entries[nearest]!)
      ? nearest
      : undefined;
  }

  const further =
    leaving === 'forward' ? kept.filter((entry) => entry > index) : [];

  // With nothing further on, Forward goes back to where it came from.
  if (leaving === 'forward' && !further.length) {
    return behind[0];
  }

  const ahead = leaving === 'forward' ? further : behind;
  const origin = entries[leaving === 'forward' ? index - 1 : index + 1];
  const elsewhere =
    origin && isHomeAddress(origin)
      ? ahead.find((entry) => !isHomeAddress(entries[entry]!))
      : undefined;

  return elsewhere ?? ahead[0];
};
