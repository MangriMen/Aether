import { useSearchParams } from '@solidjs/router';
import { createEffect } from 'solid-js';

import { SETTINGS_MODAL, useSettingsSearchParams } from '@/features/settings';
import { closeDialog, showDialog, URL_DIALOG_IDS } from '@/shared/dialogs';

import { SettingsDialog } from '../settings/SettingsDialog';

const modalId = URL_DIALOG_IDS.settings;

export const useSettingsDialogUrlBridge = () => {
  const [searchParams] = useSearchParams();
  const { close } = useSettingsSearchParams();

  createEffect(
    () => searchParams.modal,
    (modal) => {
      if (modal === SETTINGS_MODAL) {
        showDialog(modalId, SettingsDialog, { onOpenChange: () => close() });
      } else {
        closeDialog(modalId);
      }
    },
  );
};
