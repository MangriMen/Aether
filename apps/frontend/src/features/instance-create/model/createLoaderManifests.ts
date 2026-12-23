import { createMemo } from 'solid-js';

import type { ModLoader } from '@/features/minecraft';

import {
  useLoaderVersionManifest,
  useMinecraftVersionManifest,
} from '@/features/minecraft';

import { loaderManifestToMapped } from './loaderManifestToMapped';

/**
 * The game version manifest and every loader manifest, with the load state of those the
 * selected loader needs.
 */
export const createLoaderManifests = (loader: () => ModLoader | undefined) => {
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

  // Only the manifests the selected loader needs matter for the select.
  const activeQueries = () => {
    const selected = loader();

    return selected && selected !== 'vanilla'
      ? [versionManifest, loaderQueries[selected]]
      : [versionManifest];
  };

  // A failed refetch keeps the manifest, and the form goes on with it.
  const hasLoadError = () => activeQueries().some((q) => q.isFailed());
  const isLoading = () =>
    !hasLoadError() && activeQueries().some((q) => q.data() === undefined);

  const retry = () => {
    for (const { refetch, error } of activeQueries()) {
      if (error()) {
        refetch();
      }
    }
  };

  return { gameVersions, loaderVersions, hasLoadError, isLoading, retry };
};
