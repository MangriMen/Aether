import { createEffect, createMemo, getOwner, on } from 'solid-js';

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
    on(
      [isUpdateAvailable, isUpdateToastEnabled],
      ([isAvailable, isToastEnabled]) => {
        const data = updateData();

        if (isToastEnabled && isAvailable && data) {
          showUpdateAvailable(data, owner);
        }
      },
    ),
  );
};
