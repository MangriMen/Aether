/** Where a list was left, by the entry of the history it was left in. */
const keptPlaces = new Map<string, { page: string; top: number }>();

/**
 * The key of an entry, kept in its state. A pushed entry comes without one, so only Back and
 * Forward, and nothing else, lead to a place that was kept.
 */
const STATE_KEY = 'scrollMemoryKey';

const readState = () => window.history.state as Record<string, unknown> | null;

const readKey = (): string | undefined => {
  const key = readState()?.[STATE_KEY];

  return typeof key === 'string' ? key : undefined;
};

/** The key of the entry shown now; an entry without one gets it. */
export const stampEntry = (): string => {
  const known = readKey();

  if (known) {
    return known;
  }

  const key = crypto.randomUUID();
  window.history.replaceState({ ...readState(), [STATE_KEY]: key }, '');

  return key;
};

export const keepTop = (key: string, page: string, top: number): void => {
  keptPlaces.set(key, { page, top });
};

/**
 * Where the list of `page` was left in the entry shown now; `undefined` for a new one. The page
 * is asked for: a page opened by a press is up before its own entry is, and the one still shown
 * may be of another list.
 */
export const getKeptTop = (page: string): number | undefined => {
  const key = readKey();
  const kept = key ? keptPlaces.get(key) : undefined;

  return kept?.page === page ? kept.top : undefined;
};
