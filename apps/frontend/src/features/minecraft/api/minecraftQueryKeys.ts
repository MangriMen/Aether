import type { ModLoader } from '../model/modLoader';

export const minecraftKeys = {
  all: ['minecraft'] as const,
  minecraftVersionManifest: () =>
    [...minecraftKeys.all, 'minecraft_version_manifest'] as const,
  loaderVersionManifest: (loader: ModLoader) =>
    [...minecraftKeys.all, 'loader_version_manifest', loader] as const,
} as const;
