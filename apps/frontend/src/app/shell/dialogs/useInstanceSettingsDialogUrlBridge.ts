import { useMatch, useNavigate } from '@solidjs/router';
import { createEffect } from 'solid-js';

import { INSTANCE_ROUTE_PATTERNS, INSTANCE_ROUTES } from '@/features/instance';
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
  const navigate = useNavigate();

  createEffect(
    () => overHome()?.params.id ?? overPage()?.params.id,
    (instanceId) => {
      if (!instanceId) {
        closeDialog(dialogId);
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
            void navigate(APP_ROUTES.HOME, { replace: true });
          } else {
            dismiss();
          }
        },
      });
    },
  );
};
