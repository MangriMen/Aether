import type {
  MappedLoaderManifest,
  Version,
  ModLoader,
} from '@/features/minecraft';

import { LOADER_VERSION_STABLE } from './selection';

/** The manifest of each mod loader; absent while it is not loaded. */
type LoaderManifests = Partial<
  Record<Exclude<ModLoader, 'vanilla'>, MappedLoaderManifest>
>;

export const filterGameVersions = (
  versions: Version[],
  shouldIncludeSnapshots?: boolean,
) =>
  versions.filter(
    (version) => version.type === 'release' || shouldIncludeSnapshots,
  );

const normalize = (text: string) => text.trim().toLowerCase();

/** A search of the version list: «1.20» keeps «1.20.4» too. */
export const matchesVersion = (id: string, query: string) =>
  id.toLowerCase().includes(normalize(query));

/** The exact match first, then the ids that start with the query, then the rest. */
export const sortVersionsByQuery = (versions: Version[], query: string) => {
  const wanted = normalize(query);

  if (!wanted) {
    return versions;
  }

  const rank = ({ id }: Version) => {
    const name = id.toLowerCase();

    if (name === wanted) {
      return 0;
    }

    return name.startsWith(wanted) ? 1 : 2;
  };

  // A stable sort: within a rank the versions keep the order they came in.
  return [...versions].sort((a, b) => rank(a) - rank(b));
};

export const filterGameVersionsForLoader = (
  loader: ModLoader,
  versions: Version[],
  loaderVersions: LoaderManifests,
) => {
  if (loader === 'vanilla') {
    return versions;
  }

  return versions.filter(
    (version) => !!loaderVersions[loader]?.gameVersions[version.id],
  );
};

const getVersionLoaders = (
  manifest: MappedLoaderManifest | undefined,
  gameVersion: string,
) => {
  const version = manifest?.gameVersions[gameVersion];

  if (!version) {
    return [];
  }

  return version.versionGroup
    ? (manifest?.versionGroups[version.versionGroup]?.loaders ?? [])
    : version.loaders;
};

export const getLoaderVersionsForGameVersion = (
  loader: ModLoader,
  gameVersion: string | undefined,
  loaderVersions: LoaderManifests,
) => {
  if (loader === 'vanilla' || !gameVersion) {
    return [];
  }

  // Fabric lists its loader versions once, for all game versions, under a placeholder.
  const manifestKey =
    loader === 'fabric' ? '${modrinth.gameVersion}' : gameVersion;

  return getVersionLoaders(loaderVersions[loader], manifestKey);
};

/**
 * What the core is asked for. Stable is never named: the default of the core already takes it
 * and falls back to the latest one, while naming it fails for a loader with no stable version.
 */
export const getRequestedLoaderVersion = (
  loader: ModLoader,
  loaderVersion: string,
) =>
  loader === 'vanilla' || loaderVersion === LOADER_VERSION_STABLE
    ? undefined
    : loaderVersion;
