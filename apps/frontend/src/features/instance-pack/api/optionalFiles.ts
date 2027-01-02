import { useMutation } from '@tanstack/solid-query';

import { showError } from '@/features/errors';
import { useInstanceName, type Instance } from '@/features/instance';
import { instanceCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';

import type { OptionalFile } from '../model/optionalFiles';

import { getWaitingGame, type WaitingGame } from '../model/waitingGame';

export type ListedOptionalFiles = {
  files: OptionalFile[];
  /** The game an update would move the instance to. */
  newGame: WaitingGame | undefined;
};

/** What the files are listed for: an update that is to follow, or only the choice between them. */
export type OptionalFilesPurpose = 'update' | 'choice';

/**
 * What of the pack of an instance, as an update would bring it, the user may leave out. Only on
 * their click: the plugin goes to the network, and may ask them for a permission.
 */
export const useListOptionalFiles = () => {
  const [{ t }] = useTranslation();
  const nameOf = useInstanceName();

  return useMutation(() => ({
    mutationFn: async ({
      id,
    }: {
      id: Instance['id'];
      purpose: OptionalFilesPurpose;
    }): Promise<ListedOptionalFiles> => {
      const [{ files, game }, instance] = await Promise.all([
        instanceCommands.listOptionalFilesOfInstance(id),
        instanceCommands.get(id),
      ]);

      if (!game) {
        return { files, newGame: getWaitingGame(id) };
      }

      const isSameGame =
        game.gameVersion === instance.gameVersion &&
        game.modLoader === instance.loader;

      return { files, newGame: isSameGame ? undefined : game };
    },
    onError: (err, { id, purpose }) => {
      void nameOf(id).then((name) => {
        showError({
          title:
            purpose === 'update'
              ? t('instance.updateError', { name })
              : t('instance.optionalFiles.listError', { name }),
          err,
          t,
        });
      });
    },
  }));
};
