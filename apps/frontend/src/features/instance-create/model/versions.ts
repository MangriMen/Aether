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

/** A search of the version list: «1.20» keeps «1.20.4» too. */
export const matchesVersion = (id: string, query: string) =>
  id.toLowerCase().includes(query.trim().toLowerCase());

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
