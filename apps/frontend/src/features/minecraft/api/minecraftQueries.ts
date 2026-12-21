import type { Accessor } from 'solid-js';

import { minecraftCommands } from '@/platform/ipc';
import { useQuery } from '@/shared/query';

import type { ModLoader } from '../model/modLoader';

import { minecraftKeys } from './minecraftQueryKeys';

export const useMinecraftVersionManifest = () =>
  useQuery(() => ({
    queryKey: minecraftKeys.minecraft.minecraftVersionManifest(),
    queryFn: minecraftCommands.getMinecraftVersionManifest,
  }));

export const useLoaderVersionManifest = (loader: Accessor<ModLoader>) =>
  useQuery(() => {
    const current = loader();

    return {
      queryKey: minecraftKeys.minecraft.loaderVersionManifest(current),
      queryFn: () => minecraftCommands.getLoaderVersionManifest(current),
    };
  });
