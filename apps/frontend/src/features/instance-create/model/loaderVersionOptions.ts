import type { ModdedLoaderVersion, ModLoader } from '@/features/minecraft';

import {
  LOADER_VERSION_LATEST,
  LOADER_VERSION_NOT_NEEDED,
  LOADER_VERSION_STABLE,
} from './selection';

const alias = (id: string): ModdedLoaderVersion => ({
  id,
  url: '',
  stable: false,
});

// An empty list says nothing yet: no game version is selected, or the manifest is loading.
const isStableMissing = (versions: readonly ModdedLoaderVersion[]) =>
  versions.length > 0 && !versions.some((version) => version.stable);

/** The stable one, the latest one, then every version by number. */
export const loaderVersionOptions = (
  loader: ModLoader,
  versions: readonly ModdedLoaderVersion[],
): ModdedLoaderVersion[] =>
  loader === 'vanilla'
    ? [alias(LOADER_VERSION_NOT_NEEDED)]
    : [
        ...(isStableMissing(versions) ? [] : [alias(LOADER_VERSION_STABLE)]),
        alias(LOADER_VERSION_LATEST),
        ...versions,
      ];

/** Shown, not stored: a request for the stable one ends up at the latest anyway. */
export const shownLoaderVersion = (
  loader: ModLoader,
  versions: readonly ModdedLoaderVersion[],
  value: string,
) => {
  if (loader === 'vanilla') {
    return LOADER_VERSION_NOT_NEEDED;
  }

  return isStableMissing(versions) && value === LOADER_VERSION_STABLE
    ? LOADER_VERSION_LATEST
    : value;
};
