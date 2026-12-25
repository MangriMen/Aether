import type { Instance, PackUpdate } from '@/features/instance';

import { MOD_LOADER_NAMES } from '@/features/minecraft';

type AvailableUpdate = Extract<PackUpdate, { status: 'available' }>;

type VersionSupport = { gameVersions: string[]; loaders: string[] };

/**
 * The game and loader the update would move the instance to, `undefined` when the version it
 * installs is for the current ones too. The check names one of each; `listed` has them all.
 */
export const getGameChange = (
  instance: Pick<Instance, 'gameVersion' | 'loader'>,
  update: AvailableUpdate,
  listed: VersionSupport | undefined,
): string | undefined => {
  const keepsGame =
    update.gameVersion === instance.gameVersion ||
    listed?.gameVersions.includes(instance.gameVersion);
  const keepsLoader =
    update.modLoader === instance.loader ||
    listed?.loaders.includes(instance.loader);

  if (keepsGame && keepsLoader) {
    return;
  }

  return `Minecraft ${update.gameVersion}, ${MOD_LOADER_NAMES[update.modLoader]}`;
};
