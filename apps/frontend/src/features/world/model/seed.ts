/** A source of numbers in [0, 1) that repeats for the same seed. */
export type Random = () => number;

/**
 * The seed of an instance that has none of its own: FNV-1a over the id with a final
 * scramble. Changing it changes the island of every instance.
 */
export const getSeedFromId = (id: string): number => {
  let hash = 2166136261;

  for (const char of id) {
    hash = Math.imul(hash ^ (char.codePointAt(0) ?? 0), 16777619);
  }

  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0x5bd1e995);

  return (hash ^ (hash >>> 15)) >>> 0;
};

/** Mulberry32: integer arithmetic only, so every engine gives the same numbers. */
export const createRandom = (seed: number): Random => {
  let state = seed | 0;

  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;

    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
};

/** The stream the shapes of a world are drawn from, apart from the one of its patches. */
export const createShapeRandom = (seed: number): Random =>
  createRandom(seed ^ 0x9e37);

/** A whole number from 0 to `count - 1`. */
export const randomIndex = (random: Random, count: number): number =>
  Math.floor(random() * count);

/** A linear congruential stream: the one damage is drawn from. */
export const createDamageRandom = (seed: number): Random => {
  let state = (seed ^ 0x5bd1e995) >>> 0;

  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;

    return state / 4294967296;
  };
};
