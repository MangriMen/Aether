import { createSignal, onFlush } from 'solid-js';

import type { UpdateStatus } from '../model/update';

import { useRunningGames } from './useRunningGames';
import { useUpdate } from './useUpdate';

/** Installing an update behind the restart warning, wherever it is offered from. */
export const useUpdateConfirmation = (
  update: () => UpdateStatus | null | undefined,
  onInstalled?: () => void,
) => {
  const { isUpdating, updateAndRestart } = useUpdate();
  const runningGames = useRunningGames();
  const [isDialogOpen, setIsDialogOpen] = createSignal(false);

  const close = () => {
    setIsDialogOpen(false);
  };

  // A failed install has been shown by the mutation: the offer stays, to try again.
  const install = async () => {
    // `mutate` holds writes queued before it: without onFlush the dialog stays until the install ends.
    onFlush(close);

    if (await updateAndRestart(update() ?? null, runningGames.keepsGames())) {
      onInstalled?.();
    }
  };

  return {
    isUpdating,
    isBlocked: runningGames.isBlocked,
    /** The games that stand in the way of the install. */
    blockingGames: () => (runningGames.isBlocked() ? runningGames.names() : []),
    ask: () => {
      setIsDialogOpen(true);
    },
    /** Spread onto `UpdateAndRestartWarningDialog`. */
    dialogProps: {
      get open() {
        return isDialogOpen();
      },
      get keptGames() {
        return runningGames.keepsGames() ? runningGames.names() : [];
      },
      onOpenChange: setIsDialogOpen,
      onOk: install,
      onCancel: close,
    },
  };
};
