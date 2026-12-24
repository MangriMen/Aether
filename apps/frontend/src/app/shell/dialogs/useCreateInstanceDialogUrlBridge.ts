import { useSearchParams } from '@solidjs/router';
import { createEffect } from 'solid-js';

import {
  CREATE_INSTANCE_MODAL,
  CreateInstanceDialog,
} from '@/features/instance-create';
import { SETTINGS_MODAL } from '@/features/settings';
import {
  closeDialog,
  showUrlDialog,
  useModalDialogUrl,
} from '@/shared/dialogs';

const dialogId = 'create-instance';

export const useCreateInstanceDialogUrlBridge = () => {
  const [searchParams] = useSearchParams();
  const { close } = useModalDialogUrl(CREATE_INSTANCE_MODAL);

  createEffect(
    () => searchParams.modal,
    (modal) => {
      if (modal === CREATE_INSTANCE_MODAL) {
        // Removed once closed, so that the next opening starts with an empty form.
        showUrlDialog(dialogId, CreateInstanceDialog, {
          onOpenChange: (open) => {
            if (!open) {
              close();
            }
          },
        });
      } else if (modal !== SETTINGS_MODAL) {
        // The settings open over this dialog (the update banner stays clickable), and its form
        // must be there when they close.
        closeDialog(dialogId);
      }
    },
  );
};
