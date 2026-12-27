import type { ContentVersion } from '@/features/content';
import type { Instance, PackUpdate } from '@/features/instance';

import { MOD_LOADER_NAMES } from '@/features/minecraft';

type VersionGame = Pick<
  Extract<PackUpdate, { status: 'available' }>,
  'gameVersion' | 'modLoader'
>;

type VersionSupport = Pick<ContentVersion, 'gameVersions' | 'loaders'>;

type InstanceGame = Pick<Instance, 'gameVersion' | 'loader'>;

export type GameChange = { isCertain: boolean; game: string };

/**
 * The game and loader the update would move the instance to, `undefined` when it keeps the
 * current ones. The check names only one of the games a version is listed for, and a version
 * listed for several does not say which one its pack is built on: the change is certain only
 * when the list rules the current game or loader out.
 */
export const getGameChange = (
  instance: InstanceGame,
  update: VersionGame,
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

/** {@link getGameChange} for a version taken from the list, which no check was made for. */
export const getListedGameChange = (
  instance: InstanceGame,
  listed: VersionSupport,
): GameChange | undefined => {
  const [gameVersion] = listed.gameVersions;

  if (gameVersion === undefined) {
    return;
  }

  const modLoader = listed.loaders.includes(instance.loader)
    ? instance.loader
    : (listed.loaders[0] ?? instance.loader);

  return getGameChange(instance, { gameVersion, modLoader }, listed);
};

const isOlderGame = (version: string, than: string) =>
  version.localeCompare(than, 'en', { numeric: true }) < 0;

/**
 * Whether the worlds and the kept settings may be of a later version than `version`: it was
 * published before the installed one, which may be gone from the list, or is for an older game.
 */
export const isDowngrade = (
  instance: Pick<Instance, 'gameVersion'>,
  version: Pick<ContentVersion, 'datePublished' | 'gameVersions'>,
  installed: Pick<ContentVersion, 'datePublished'> | undefined,
): boolean =>
  !installed ||
  new Date(version.datePublished) < new Date(installed.datePublished) ||
  (version.gameVersions.length > 0 &&
    version.gameVersions.every((game) =>
      isOlderGame(game, instance.gameVersion),
    ));
