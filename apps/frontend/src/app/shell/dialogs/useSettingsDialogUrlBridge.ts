import { useSearchParams } from '@solidjs/router';
import { createEffect } from 'solid-js';

import { SETTINGS_MODAL, useSettingsSearchParams } from '@/features/settings';
import { closeDialog, showUrlDialog } from '@/shared/dialogs';

import { SettingsDialog } from '../settings/SettingsDialog';

const dialogId = 'global-settings';

export const useSettingsDialogUrlBridge = () => {
  const [searchParams] = useSearchParams();
  const { close } = useSettingsSearchParams();

  createEffect(
    () => searchParams.modal,
    (modal) => {
      if (modal === SETTINGS_MODAL) {
        showUrlDialog(dialogId, SettingsDialog, {
          onOpenChange: (open) => {
            if (!open) {
              close();
            }
          },
        });
      } else {
        closeDialog(dialogId);
      }
    },
  );
};
