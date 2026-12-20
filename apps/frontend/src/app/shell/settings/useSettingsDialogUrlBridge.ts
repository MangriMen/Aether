import { useSearchParams } from '@solidjs/router';
import { createEffect } from 'solid-js';

import { useSettingsSearchParams } from '@/features/settings';
import { closeDialog, showDialog } from '@/shared/dialogs';

import { SettingsDialog } from './SettingsDialog';

const modalId = 'global-settings';

export const useSettingsDialogUrlBridge = () => {
  const [searchParams] = useSearchParams();
  const { close } = useSettingsSearchParams();

  createEffect(
    () => searchParams.modal,
    (modal) => {
      if (modal === 'settings') {
        showDialog(
          modalId,
          SettingsDialog,
          { onOpenChange: () => close() },
          true,
        );
      } else {
        closeDialog(modalId);
      }
    },
  );
};
