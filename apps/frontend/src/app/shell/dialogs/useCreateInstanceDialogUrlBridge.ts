import { useSearchParams } from '@solidjs/router';
import { createEffect } from 'solid-js';

import { CreateInstanceDialog } from '@/features/instance-create';
import { SETTINGS_MODAL } from '@/features/settings';
import {
  closeDialog,
  showDialog,
  URL_DIALOG_IDS,
  useModalDialogUrl,
} from '@/shared/dialogs';

const modalId = URL_DIALOG_IDS.createInstance;

export const useCreateInstanceDialogUrlBridge = () => {
  const [searchParams] = useSearchParams();
  const { close } = useModalDialogUrl(modalId);

  createEffect(
    () => searchParams.modal,
    (modal) => {
      if (modal === modalId) {
        // Removed once closed, so that the next opening starts with an empty form.
        showDialog(modalId, CreateInstanceDialog, {
          onOpenChange: () => close(),
        });
      } else if (modal !== SETTINGS_MODAL) {
        // The settings open over this dialog (the update banner stays clickable), and its form
        // must be there when they close.
        closeDialog(modalId);
      }
    },
  );
};
