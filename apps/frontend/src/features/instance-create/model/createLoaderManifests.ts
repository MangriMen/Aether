import { createMemo } from 'solid-js';

import type { ModLoader } from '@/features/minecraft';

import {
  useLoaderVersionManifest,
  useMinecraftVersionManifest,
} from '@/features/minecraft';

import { loaderManifestToMapped } from './loaderManifestToMapped';

/**
 * The game version manifest and every loader manifest, with the load state of those a loader
 * needs.
 */
export const createLoaderManifests = () => {
  const versionManifest = useMinecraftVersionManifest();

  const loaderQueries = {
    forge: useLoaderVersionManifest(() => 'forge'),
    fabric: useLoaderVersionManifest(() => 'fabric'),
    quilt: useLoaderVersionManifest(() => 'quilt'),
    neoforge: useLoaderVersionManifest(() => 'neoforge'),
  };

  const mapLoaded = (query: typeof loaderQueries.forge) =>
    createMemo(() => {
      const data = query.data();

      return data ? loaderManifestToMapped(data) : undefined;
    });

  const forgeVersions = mapLoaded(loaderQueries.forge);
  const fabricVersions = mapLoaded(loaderQueries.fabric);
  const quiltVersions = mapLoaded(loaderQueries.quilt);
  const neoforgeVersions = mapLoaded(loaderQueries.neoforge);

  const loaderVersions = () => ({
    fabric: fabricVersions(),
    forge: forgeVersions(),
    quilt: quiltVersions(),
    neoforge: neoforgeVersions(),
  });

  const gameVersions = createMemo(() => versionManifest.data()?.versions ?? []);

  // Only the manifests the loader needs matter for the selects.
  const queriesOf = (loader: ModLoader) =>
    loader === 'vanilla'
      ? [versionManifest]
      : [versionManifest, loaderQueries[loader]];

  // A failed refetch keeps the manifest, and the form goes on with it.
  const hasLoadError = (loader: ModLoader) =>
    queriesOf(loader).some((q) => q.isFailed());
  const isLoading = (loader: ModLoader) =>
    !hasLoadError(loader) &&
    queriesOf(loader).some((q) => q.data() === undefined);

  const retry = (loader: ModLoader) => {
    for (const { refetch, error } of queriesOf(loader)) {
      if (error()) {
        refetch();
      }
    }
  };

  return { gameVersions, loaderVersions, hasLoadError, isLoading, retry };
};
