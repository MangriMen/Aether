import { createRoot, createSignal } from 'solid-js';

import type { Instance } from '@/features/instance';
import type { TFunction } from '@/shared/i18n';

import { MOD_LOADER_NAMES, type ModLoader } from '@/features/minecraft';

/** The game a pack is for while its instance has another: the pack or the user changed it. */
export type WaitingGame = { gameVersion: string; modLoader: ModLoader };

const [waiting, setWaiting] = createRoot(() =>
  // Written by event listeners and by the update, which may have an owner.
  createSignal<ReadonlyMap<Instance['id'], WaitingGame>>(new Map(), {
    ownedWrite: true,
  }),
);

/** As the last launch told: the plugin that updates the pack learns of it then. */
export const getWaitingGame = (id: Instance['id']) => waiting().get(id);

export const setWaitingGame = (
  id: Instance['id'],
  game: WaitingGame | undefined,
) => {
  setWaiting((current) => {
    const next = new Map(current);

    if (game) {
      next.set(id, game);
    } else {
      next.delete(id);
    }

    return next;
  });
};

export const formatGame = ({ gameVersion, modLoader }: WaitingGame) =>
  `Minecraft ${gameVersion} (${MOD_LOADER_NAMES[modLoader]})`;

/** What the question about an update by the plugin says, in paragraphs. */
export const describePluginUpdate = (
  t: TFunction,
  game: WaitingGame | undefined,
) => {
  const description = t('instance.instanceSettings.updateByPluginDescription');

  if (!game) {
    return description;
  }

  const change = t('instance.instanceSettings.updateChangesGame', {
    game: formatGame(game),
  });

  return `${description}\n\n${change}`;
};
