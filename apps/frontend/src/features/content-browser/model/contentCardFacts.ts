const RELEASE_VERSION = /^\d+(\.\d+)+$/;

const compareVersions = (a: string, b: string): number =>
  a.localeCompare(b, undefined, { numeric: true });

/**
 * The game versions of a project as one tag: `1.20.1–1.21.4`. Snapshots are left
 * out unless there is nothing else.
 */
export const summarizeGameVersions = (
  versions: readonly string[],
): string | undefined => {
  const releases = versions
    .filter((version) => RELEASE_VERSION.test(version))
    .sort(compareVersions);

  // Sources list the oldest first.
  const newest = releases.at(-1) ?? versions.at(-1);
  const oldest = releases.at(0) ?? newest;

  return oldest === newest ? oldest : `${oldest}–${newest}`;
};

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
