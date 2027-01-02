import { useMutation, useMutationState } from '@tanstack/solid-query';

import { isCancelledError, showError } from '@/features/errors';
import { useInstanceName, type Instance } from '@/features/instance';
import { instanceCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';

import type { OptionalFile } from '../model/optionalFiles';

import { getWaitingGame, type WaitingGame } from '../model/waitingGame';

export type ListedOptionalFiles = {
  instanceName: string;
  files: OptionalFile[];
  /** The game an update would move the instance to. */
  newGame: WaitingGame | undefined;
};

/** What the files are listed for: an update that is to follow, or only the choice between them. */
export type OptionalFilesPurpose = 'update' | 'choice';

type Listing = { id: Instance['id']; purpose: OptionalFilesPurpose };

const LISTING_KEY = ['instance', 'optionalFiles'];

/** What the files of an instance are being listed for, from whichever place it was started. */
export const useOptionalFilesListing = () => {
  const listings = useMutationState(() => ({
    filters: { mutationKey: LISTING_KEY, status: 'pending' },
    select: (mutation) => mutation.state.variables as Listing,
  }));

  return (id: Instance['id']) =>
    listings().find((listing) => listing.id === id)?.purpose;
};

/**
 * What of the pack of an instance, as an update would bring it, the user may leave out. Only on
 * their click: the plugin goes to the network, and may ask them for a permission.
 */
export const useListOptionalFiles = () => {
  const [{ t }] = useTranslation();
  const nameOf = useInstanceName();

  return useMutation(() => ({
    mutationKey: LISTING_KEY,
    mutationFn: async ({ id }: Listing): Promise<ListedOptionalFiles> => {
      const [{ files, game }, instance] = await Promise.all([
        instanceCommands.listOptionalFilesOfInstance(id),
        instanceCommands.get(id),
      ]);

      const isSameGame =
        game?.gameVersion === instance.gameVersion &&
        game.modLoader === instance.loader;

      return {
        instanceName: instance.name,
        files,
        // A plugin that does not name the game here may have named it at a launch.
        newGame: isSameGame ? undefined : (game ?? getWaitingGame(id)),
      };
    },
    onError: (err, { id, purpose }) => {
      if (isCancelledError(err)) {
        return;
      }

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
