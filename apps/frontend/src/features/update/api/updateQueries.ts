import { useIsMutating, useMutation } from '@tanstack/solid-query';

import { showError } from '@/features/errors';
import { updateCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';
import { useAnsweredQuery } from '@/shared/query';

import { updateKeys } from './updateQueryKeys';

/** The saved record of a game that has just started may come a moment after it. */
const GAMES_CARRY_ON_REFETCH_MS = 5000;

/**
 * A status always on screen (sidebar, title bar, toast): no update known until the check
 * answers.
 */
export const useCheckUpdate = () =>
  useAnsweredQuery(() => ({
    queryKey: updateKeys.check(),
    queryFn: updateCommands.checkForUpdates,
  }));

/**
 * Whether the games that run would carry on across the restart of an update. Asked only while
 * a game runs. A status like the check: until the answer the games are taken as lost; the
 * install checks again anyway.
 */
export const useGamesCarryOnUpdate = (games: () => readonly string[]) =>
  useAnsweredQuery(() => ({
    queryKey: updateKeys.gamesCarryOn(games()),
    queryFn: updateCommands.gamesCarryOnUpdate,
    enabled: games().length > 0,
    staleTime: 0,
    refetchInterval: GAMES_CARRY_ON_REFETCH_MS,
  }));

/** Whether an update is being installed, from whichever button started it. */
export const useIsInstallingUpdate = () => {
  const installing = useIsMutating(() => ({
    mutationKey: updateKeys.install(),
  }));

  return () => installing() > 0;
};

export const useInstallUpdate = () => {
  const [{ t }] = useTranslation();

  return useMutation(() => ({
    mutationKey: updateKeys.install(),
    /** With `allowRunningGames` the games that run are left running across the restart. */
    mutationFn: (allowRunningGames: boolean) =>
      updateCommands.installUpdate(allowRunningGames),
    // `showError` logs what the backend did not (an error that is not a launcher one).
    onError: (err) => {
      showError({ title: t('update.updateError'), err, t });
    },
  }));
};
