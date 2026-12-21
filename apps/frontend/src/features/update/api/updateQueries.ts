import { useMutation } from '@tanstack/solid-query';

import { showError } from '@/features/errors';
import { updateCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';
import { useSuspendingQuery } from '@/shared/query';

import { updateKeys } from './updateQueryKeys';

/** The saved record of a game that has just started may come a moment after it. */
const GAMES_CARRY_ON_REFETCH_MS = 5000;

// Both queries are a status that is always on screen (the sidebar, the title bar, a toast): they
// must neither wait for an answer nor throw a failure to a boundary. Only initial data does both
// in solid-query 6; it is dated 0, so the real answer is asked at once. Read `data` through
// `latest()`: a refetch would otherwise hold every write read together with it.

export const useCheckUpdate = () =>
  useSuspendingQuery(() => ({
    queryKey: updateKeys.check(),
    queryFn: updateCommands.checkForUpdates,
    // No update known until the check answers.
    initialData: null,
    initialDataUpdatedAt: 0,
  }));

/**
 * Whether the games that run would carry on across the restart of an update. Asked only while
 * a game runs. Until the answer they are taken as lost; the install checks again anyway.
 */
export const useGamesCarryOnUpdate = (games: () => readonly string[]) =>
  useSuspendingQuery(() => ({
    queryKey: updateKeys.gamesCarryOn(games()),
    queryFn: updateCommands.gamesCarryOnUpdate,
    enabled: games().length > 0,
    initialData: false,
    initialDataUpdatedAt: 0,
    staleTime: 0,
    refetchInterval: GAMES_CARRY_ON_REFETCH_MS,
  }));

export const useInstallUpdate = () => {
  const [{ t }] = useTranslation();

  return useMutation(() => ({
    /** With `allowRunningGames` the games that run are left running across the restart. */
    mutationFn: (allowRunningGames: boolean) =>
      updateCommands.installUpdate(allowRunningGames),
    // `showError` logs what the backend did not (an error that is not a launcher one).
    onError: (err) => {
      showError({ title: t('update.updateError'), err, t });
    },
  }));
};
