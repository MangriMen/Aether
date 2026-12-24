import { useMatch } from '@solidjs/router';
import { createEffect } from 'solid-js';

import { INSTANCE_ROUTE_PATTERNS, INSTANCE_ROUTES } from '@/features/instance';
import { InstanceSettingsDialog } from '@/features/instance-edit';
import {
  closeDialog,
  showDialog,
  URL_DIALOG_IDS,
  useCloseUrlDialog,
} from '@/shared/dialogs';

import { APP_ROUTES } from '../appRoutes';

const dialogId = URL_DIALOG_IDS.instanceSettings;

export const useInstanceSettingsDialogUrlBridge = () => {
  const overHome = useMatch(() => INSTANCE_ROUTE_PATTERNS.INSTANCE_DIALOG);
  const overPage = useMatch(() => INSTANCE_ROUTE_PATTERNS.INSTANCE_SETTINGS);
  const close = useCloseUrlDialog();

  createEffect(
    () => overHome()?.params.id ?? overPage()?.params.id,
    (instanceId) => {
      if (!instanceId) {
        closeDialog(dialogId);
        return;
      }

      showDialog(dialogId, InstanceSettingsDialog, {
        instanceId,
        onOpenChange: (open) => {
          if (!open) {
            close(
              overHome()
                ? APP_ROUTES.HOME
                : INSTANCE_ROUTES.INSTANCE(instanceId),
            );
          }
        },
      });
    },
  );
};
