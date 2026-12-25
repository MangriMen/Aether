import type { Instance, PackUpdate } from '@/features/instance';

import { MOD_LOADER_NAMES } from '@/features/minecraft';

type AvailableUpdate = Extract<PackUpdate, { status: 'available' }>;

type VersionSupport = { gameVersions: string[]; loaders: string[] };

export type GameChange = { isCertain: boolean; game: string };

/**
 * The game and loader the update would move the instance to, `undefined` when it keeps the
 * current ones. A version listed for several games does not say which one its pack is built
 * on, so the change is then only possible, not certain.
 */
export const getGameChange = (
  instance: Pick<Instance, 'gameVersion' | 'loader'>,
  update: AvailableUpdate,
  listed: VersionSupport | undefined,
): GameChange | undefined => {
  const games = listed?.gameVersions.length
    ? listed.gameVersions
    : [update.gameVersion];
  const isCertain = games.length === 1;
  const keepsLoader =
    update.modLoader === instance.loader ||
    listed?.loaders.includes(instance.loader);

  if (isCertain && games[0] === instance.gameVersion && keepsLoader) {
    return;
  }

  return {
    isCertain,
    game: `Minecraft ${games.join(', ')}, ${MOD_LOADER_NAMES[update.modLoader]}`,
  };
};
