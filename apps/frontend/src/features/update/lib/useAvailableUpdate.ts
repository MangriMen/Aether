import { createMemo, latest, snapshot } from 'solid-js';

import { useCheckUpdate } from '../api/updateQueries';
import { checkIsUpdateAvailable } from '../model/checkIsUpdateAvailable';

/** The update check and what it found. */
export const useAvailableUpdate = () => {
  const update = useCheckUpdate();

  // A check under way keeps the last answer without holding other writes. A plain copy, not the
  // live store: a field of it read in an effect during a check would throw.
  const data = createMemo(() => latest(() => snapshot(update.data)));

  const isUpdateAvailable = createMemo(() => checkIsUpdateAvailable(data()));

  return { update, data, isUpdateAvailable };
};
