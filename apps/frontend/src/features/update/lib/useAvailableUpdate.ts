import { createMemo } from 'solid-js';

import { useCheckUpdate } from '../api/updateQueries';
import { checkIsUpdateAvailable } from '../model/checkIsUpdateAvailable';

/** The update check and what it found: `null` until it answers, or when nothing was found. */
export const useAvailableUpdate = () => {
  const { query: update, data: answered, isFetching } = useCheckUpdate();

  const data = () => answered() ?? null;

  const isUpdateAvailable = createMemo(() => checkIsUpdateAvailable(data()));

  return { update, data, isFetching, isUpdateAvailable };
};
