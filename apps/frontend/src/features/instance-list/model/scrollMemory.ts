/** Where the list was left, by the entry of the history it was left in. */
const keptTops = new Map<string, number>();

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

export const keepTop = (key: string, top: number): void => {
  keptTops.set(key, top);
};

/**
 * Where to scroll to on coming to the entry shown now: no further than the content goes by now.
 * `undefined` for a new one.
 */
export const getKeptTop = ({
  scrollHeight,
  clientHeight,
}: HTMLElement): number | undefined => {
  const key = readKey();
  const top = key ? keptTops.get(key) : undefined;

  return top === undefined
    ? undefined
    : Math.max(0, Math.min(top, scrollHeight - clientHeight));
};
