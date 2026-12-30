const RELEASE_VERSION = /^\d+(\.\d+)+$/;

const compareVersions = (a: string, b: string): number =>
  a.localeCompare(b, undefined, { numeric: true });

/**
 * Game versions as one label: `1.20.1–1.21.4`. Snapshots are left out unless there
 * is nothing else.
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
