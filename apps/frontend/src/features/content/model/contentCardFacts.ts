/** `game-mechanics` → `gameMechanics`: a category of a source as a dictionary key. */
export const categoryToKey = (category: string): string =>
  category.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());

/** For a category without a translation: `game-mechanics` → `Game mechanics`. */
export const humanizeCategory = (category: string): string => {
  const words = category.replace(/[-_](?=[a-z0-9])/gi, ' ').trim();

  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** A source may send a date as anything; what is not one is left out. */
export const toKnownDate = (
  date: string | null | undefined,
): string | undefined =>
  date && !Number.isNaN(Date.parse(date)) ? date : undefined;
