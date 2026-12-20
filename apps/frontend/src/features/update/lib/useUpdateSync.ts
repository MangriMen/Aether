import { createEffect, createMemo, getOwner, untrack } from 'solid-js';

import {
  UpdateNotificationStyle,
  useUpdateNotificationStyle,
} from '../model/updateNotificationStyle';
import { showUpdateAvailable } from '../ui/showUpdateAvailable';
import { useAvailableUpdate } from './useAvailableUpdate';

export const useUpdateSync = () => {
  const owner = getOwner();
  const [updateNotificationStyle] = useUpdateNotificationStyle();
  const { data: updateData, isUpdateAvailable } = useAvailableUpdate();

  const isUpdateToastEnabled = createMemo(
    () => updateNotificationStyle() === UpdateNotificationStyle.Toast,
  );

  // Switching the toast on while an update waits shows it too.
  createEffect(
    () => [isUpdateAvailable(), isUpdateToastEnabled()] as const,
    ([isAvailable, isToastEnabled]) => {
      // The data as it is when the toast is due: a refetch alone does not show the toast again.
      const data = untrack(updateData);

      if (isToastEnabled && isAvailable && data) {
        showUpdateAvailable(data, owner);
      }
    },
  );
};
