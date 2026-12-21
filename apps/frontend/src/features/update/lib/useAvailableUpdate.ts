import { createMemo } from 'solid-js';

import { useCheckUpdate } from '../api/updateQueries';
import { checkIsUpdateAvailable } from '../model/checkIsUpdateAvailable';

/** The update check and what it found. */
export const useAvailableUpdate = () => {
  const update = useCheckUpdate();

  const data = () => update.data;

  const isUpdateAvailable = createMemo(() =>
    checkIsUpdateAvailable(data() ?? null),
  );

  return { update, data, isUpdateAvailable };
};
