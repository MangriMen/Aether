import type { Accessor } from 'solid-js';

import { minecraftCommands } from '@/platform/ipc';
import { useAnsweredQuery } from '@/shared/query';

import type { ModLoader } from '../model/modLoader';

import { minecraftKeys } from './minecraftQueryKeys';

export const useMinecraftVersionManifest = () =>
  useAnsweredQuery(() => ({
    queryKey: minecraftKeys.minecraftVersionManifest(),
    queryFn: minecraftCommands.getMinecraftVersionManifest,
  }));

export const useLoaderVersionManifest = (loader: Accessor<ModLoader>) =>
  useAnsweredQuery(() => {
    const current = loader();

    return {
      queryKey: minecraftKeys.loaderVersionManifest(current),
      queryFn: () => minecraftCommands.getLoaderVersionManifest(current),
    };
  });
