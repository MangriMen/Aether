import { createMemo, latest, snapshot } from 'solid-js';

import { useCheckUpdate } from '../api/updateQueries';
import { checkIsUpdateAvailable } from '../model/checkIsUpdateAvailable';

/** The update check and what it found. */
export const useAvailableUpdate = () => {
  const update = useCheckUpdate();

  // `latest` and a copy: see `useSuspendingQuery` on a status always on screen.
  const data = createMemo(() => latest(() => snapshot(update.data)));

  const isUpdateAvailable = createMemo(() => checkIsUpdateAvailable(data()));

  return { update, data, isUpdateAvailable };
};
