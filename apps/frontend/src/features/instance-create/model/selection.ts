import type {
  ModdedLoaderVersion,
  ModLoader,
  Version,
} from '@/features/minecraft';

import type { LoaderChoice } from './instanceChoices';

/** The wanted loader, or the first one that can be chosen instead of it. */
export const resolveLoader = (
  wanted: ModLoader,
  loaders: readonly LoaderChoice[],
): ModLoader => {
  const available = loaders.filter((loader) => !loader.unavailableReason);

  return available.some((loader) => loader.value === wanted)
    ? wanted
    : (available[0]?.value ?? wanted);
};

const newestVersion = (versions: readonly Version[]) =>
  (versions.find((version) => version.type === 'release') ?? versions[0])?.id;

export type GameVersionResolution = {
  id: string | undefined;
  /** The wanted version, when the list does not have it and `id` stands in. */
  missing?: string;
};

/**
 * The wanted version stays remembered while another one stands in, so it comes back with a list
 * that has it. Nothing wanted means the newest of all versions.
 */
export const resolveGameVersion = (
  wanted: string | undefined,
  all: readonly Version[],
  available: readonly Version[],
): GameVersionResolution => {
  const target = wanted ?? newestVersion(all);

  if (available.some((version) => version.id === target)) {
    return { id: target };
  }

  const id = newestVersion(available);

  return id === undefined ? { id } : { id, missing: target };
};

export const LOADER_VERSION_STABLE = 'stable';
export const LOADER_VERSION_LATEST = 'latest';
/** Stands for the loader version of a loader that has none. */
export const LOADER_VERSION_NOT_NEEDED = 'not-needed';

/** A picked loader version, with the pair it was picked for. */
export type LoaderVersionPick = {
  loader: ModLoader;
  gameVersion: string;
  value: string;
};

/** `stable`, `latest` or a version id that the current pair has. */
export const resolveLoaderVersion = (
  pick: LoaderVersionPick | undefined,
  loader: ModLoader,
  gameVersion: string | undefined,
  versions: readonly ModdedLoaderVersion[],
): string => {
  if (!pick || pick.loader !== loader || pick.gameVersion !== gameVersion) {
    return LOADER_VERSION_STABLE;
  }

  const isOffered =
    pick.value === LOADER_VERSION_STABLE ||
    pick.value === LOADER_VERSION_LATEST ||
    versions.some((version) => version.id === pick.value);

  return isOffered ? pick.value : LOADER_VERSION_STABLE;
};
