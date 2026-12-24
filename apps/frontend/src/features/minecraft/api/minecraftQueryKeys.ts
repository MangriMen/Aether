import type { ModLoader } from '../model/modLoader';

export const minecraftKeys = {
  all: ['minecraft'] as const,
  minecraftVersionManifest: () =>
    [...minecraftKeys.all, 'minecraftVersionManifest'] as const,
  loaderVersionManifest: (loader: ModLoader) =>
    [...minecraftKeys.all, 'loaderVersionManifest', loader] as const,
} as const;
