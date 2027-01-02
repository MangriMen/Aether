import type { ContentVersion } from '@/features/content';
import type { Instance, PackUpdate } from '@/features/instance';
import type { TFunction } from '@/shared/i18n';

import {
  describePluginUpdate,
  type WaitingGame,
} from '@/features/instance-pack';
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

/** What the question about installing a version of the pack says, in paragraphs. */
export const describeInstall = (
  t: TFunction,
  gameChange?: GameChange,
  downgrade = false,
) => {
  const sentences = [t('instance.instanceSettings.updateDescription')];

  // Before the long text, where it would be missed.
  if (downgrade) {
    sentences.unshift(t('instance.instanceSettings.downgradeWarning'));
  }

  if (gameChange) {
    const key = gameChange.isCertain
      ? 'instance.instanceSettings.updateChangesGame'
      : 'instance.instanceSettings.updateMayChangeGame';

    sentences.push(t(key, { game: gameChange.game }));
  }

  return sentences.join('\n\n');
};

/** The same for the version the update itself picks, as far as the check knows of it. */
export const describeUpdate = (
  t: TFunction,
  instance: InstanceGame,
  found: PackUpdate | undefined,
  findListed: (id: string) => VersionSupport | undefined,
  /** The game a pack its plugin updates has moved to, when a launch told. */
  waitingGame: WaitingGame | undefined,
) => {
  if (!found) {
    return t('instance.instanceSettings.updateUncheckedDescription');
  }

  if (found.status === 'unknown') {
    return describePluginUpdate(t, waitingGame);
  }

  return describeInstall(
    t,
    found.status === 'available'
      ? getGameChange(instance, found, findListed(found.versionId))
      : undefined,
  );
};
