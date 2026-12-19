import { createEffect, createMemo, getOwner, on } from 'solid-js';

import { loadedData } from '@/shared/query';

import { useCheckUpdate } from '../api/updateQueries';
import { checkIsUpdateAvailable } from '../model/checkIsUpdateAvailable';
import {
  UpdateNotificationStyle,
  updateNotificationStyle,
} from '../model/updateNotificationStyle';
import { showUpdateAvailable } from '../ui/showUpdateAvailable';

export const useUpdateSync = () => {
  const owner = getOwner();
  const update = useCheckUpdate();

  const updateData = () => loadedData(update);

  const isUpdateAvailable = createMemo(() => {
    const data = updateData();

    return data ? checkIsUpdateAvailable(data) : false;
  });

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
