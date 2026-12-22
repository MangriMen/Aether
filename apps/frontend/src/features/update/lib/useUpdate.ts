import type { UpdateStatus } from '../model/update';

import { useInstallUpdate, useIsInstallingUpdate } from '../api/updateQueries';
import { checkIsUpdateAvailable } from '../model/checkIsUpdateAvailable';

export const useUpdate = () => {
  const { mutate: installUpdate } = useInstallUpdate();
  const isUpdating = useIsInstallingUpdate();

  /**
   * Whether the update was installed; a failure is shown by the mutation itself. With
   * `allowRunningGames` the games that run are left running across the restart.
   */
  const updateAndRestart = async (
    update: UpdateStatus | null,
    allowRunningGames = false,
  ): Promise<boolean> => {
    if (!checkIsUpdateAvailable(update)) {
      return false;
    }

    try {
      await installUpdate(allowRunningGames);
      return true;
    } catch {
      return false;
    }
  };

  return { isUpdating, updateAndRestart };
};
