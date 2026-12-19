import { createMemo } from 'solid-js';

import { loadedData } from '@/shared/query';

import { useCheckUpdate } from '../api/updateQueries';
import { checkIsUpdateAvailable } from '../model/checkIsUpdateAvailable';

/**
 * The update check and what it found. The check goes to the network, so what it found is read only
 * once it has loaded: nothing waits on it.
 */
export const useAvailableUpdate = () => {
  const update = useCheckUpdate();

  const data = () => loadedData(update);

  const isUpdateAvailable = createMemo(() =>
    checkIsUpdateAvailable(data() ?? null),
  );

  return { update, data, isUpdateAvailable };
};
