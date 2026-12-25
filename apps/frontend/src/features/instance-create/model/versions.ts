import type {
  MappedLoaderManifest,
  Version,
  ModLoader,
} from '@/features/minecraft';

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

export const filterGameVersionsForLoader = (
  loader: ModLoader | undefined,
  versions: Version[],
  loaderVersions: LoaderManifests,
) => {
  if (!loader || loader === 'vanilla') {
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
  loader: ModLoader | undefined,
  gameVersion: string | undefined,
  loaderVersions: LoaderManifests,
) => {
  if (!loader || !gameVersion) {
    return [];
  }

  const dummyReplaceString = '${modrinth.gameVersion}';

  switch (loader) {
    case 'forge':
      return getVersionLoaders(loaderVersions.forge, gameVersion);
    case 'fabric':
      return getVersionLoaders(loaderVersions.fabric, dummyReplaceString);
    case 'quilt':
      return getVersionLoaders(loaderVersions.quilt, gameVersion);
    case 'neoforge':
      return getVersionLoaders(loaderVersions.neoforge, gameVersion);
    default:
      return [];
  }
};

/**
 * What the core is asked for. Stable is never named: the default of the core already takes it
 * and falls back to the latest one, while naming it fails for a loader with no stable version.
 */
export const getRequestedLoaderVersion = (choice: {
  loader: ModLoader;
  loaderVersionType?: string;
  loaderVersion?: string;
}) => {
  if (choice.loader === 'vanilla') {
    return undefined;
  }

  switch (choice.loaderVersionType) {
    case 'latest':
      return 'latest';
    case 'other':
      return choice.loaderVersion;
    default:
      return undefined;
  }
};
