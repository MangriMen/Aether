import type { Instance, PackUpdate } from '@/features/instance';

import { MOD_LOADER_NAMES } from '@/features/minecraft';

type AvailableUpdate = Extract<PackUpdate, { status: 'available' }>;

type VersionSupport = { gameVersions: string[]; loaders: string[] };

export type GameChange = { isCertain: boolean; game: string };

/**
 * The game and loader the update would move the instance to, `undefined` when it keeps the
 * current ones. The check names only one of the games a version is listed for, and a version
 * listed for several does not say which one its pack is built on: the change is certain only
 * when the list rules the current game or loader out.
 */
export const getGameChange = (
  instance: Pick<Instance, 'gameVersion' | 'loader'>,
  update: AvailableUpdate,
  listed: VersionSupport | undefined,
): GameChange | undefined => {
  const games = listed?.gameVersions.length
    ? listed.gameVersions
    : [update.gameVersion];
  const keepsGame = games.includes(instance.gameVersion);
  const keepsLoader =
    update.modLoader === instance.loader ||
    Boolean(listed?.loaders.includes(instance.loader));

  if (listed && games.length === 1 && keepsGame && keepsLoader) {
    return;
  }

  return {
    isCertain: Boolean(listed) && !(keepsGame && keepsLoader),
    game: `Minecraft ${games.join(' / ')} (${MOD_LOADER_NAMES[update.modLoader]})`,
  };
};
