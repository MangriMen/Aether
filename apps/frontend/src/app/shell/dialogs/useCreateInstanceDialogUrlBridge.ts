import { useLocation, useSearchParams } from '@solidjs/router';
import { createEffect } from 'solid-js';

import {
  CREATE_INSTANCE_MODAL,
  CreateInstanceDialog,
} from '@/features/instance-create';
import { SETTINGS_MODAL, SettingsTab } from '@/features/settings';
import {
  closeDialog,
  showUrlDialog,
  useModalDialogUrl,
} from '@/shared/dialogs';

const dialogId = 'create-instance';

export const useCreateInstanceDialogUrlBridge = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const { close } = useModalDialogUrl(CREATE_INSTANCE_MODAL);

  // Takes the place of this dialog's history entry, so that Back does not bring it up again, and
  // keeps the entry's state for the settings to close by. The dialog is closed by hand: the
  // settings opened over it would leave it there.
  const openPlugins = () => {
    closeDialog(dialogId);
    setSearchParams(
      { modal: SETTINGS_MODAL, tab: SettingsTab.Plugins },
      { replace: true, state: location.state },
    );
  };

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
          onOpenPlugins: openPlugins,
        });
      } else if (modal !== SETTINGS_MODAL) {
        // The settings open over this dialog (the update banner stays clickable), and its form
        // must be there when they close.
        closeDialog(dialogId);
      }
    },
  );
};
