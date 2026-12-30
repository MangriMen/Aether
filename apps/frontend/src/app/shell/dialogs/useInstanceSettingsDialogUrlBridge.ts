import { useMatch } from '@solidjs/router';
import { createEffect } from 'solid-js';

import {
  INSTANCE_ROUTE_PATTERNS,
  INSTANCE_ROUTES,
  useLeaveRemovedInstance,
  wasInstanceRemoved,
} from '@/features/instance';
import { InstanceSettingsDialog } from '@/features/instance-edit';
import {
  closeDialog,
  showUrlDialog,
  useCloseUrlDialog,
} from '@/shared/dialogs';

import { APP_ROUTES } from '../appRoutes';

const dialogId = 'instance-settings';

export const useInstanceSettingsDialogUrlBridge = () => {
  const overHome = useMatch(() => INSTANCE_ROUTE_PATTERNS.INSTANCE_DIALOG);
  const overPage = useMatch(() => INSTANCE_ROUTE_PATTERNS.INSTANCE_SETTINGS);
  const close = useCloseUrlDialog();
  const leave = useLeaveRemovedInstance();

  createEffect(
    () => overHome()?.params.id ?? overPage()?.params.id,
    (instanceId) => {
      if (!instanceId) {
        closeDialog(dialogId);
        return;
      }

      // Back or Forward to the settings of one deleted since.
      if (wasInstanceRemoved(instanceId)) {
        closeDialog(dialogId);
        leave(false);
        return;
      }

      const dismiss = () =>
        close(
          overHome() ? APP_ROUTES.HOME : INSTANCE_ROUTES.INSTANCE(instanceId),
        );

      showUrlDialog(dialogId, InstanceSettingsDialog, {
        instanceId,
        onOpenChange: (open) => {
          if (!open) {
            dismiss();
          }
        },
        // A deleted instance leaves the home page. Over its own page the window closes as
        // usual, and that page, with nothing to show, goes there itself.
        onRemoved: () => {
          // A window closed a moment ago stays mounted while it leaves, and can still say so.
          if (!overHome() && !overPage()) {
            return;
          }

          if (overHome()) {
            leave(true);
          } else {
            dismiss();
          }
        },
      });
    },
  );
};
