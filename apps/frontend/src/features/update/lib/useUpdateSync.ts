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

  // The version the toast is due for. A check that finds the same one changes nothing, so a
  // toast the user has closed stays closed until another version comes.
  const toastVersion = createMemo(() =>
    isUpdateToastEnabled() && isUpdateAvailable()
      ? (updateData()?.version ?? '')
      : undefined,
  );

  createEffect(toastVersion, (version) => {
    const data = untrack(updateData);

    if (version === undefined || !data) {
      return;
    }

    // The toast goes with its version, and with the toast style.
    return showUpdateAvailable(data, owner);
  });
};
