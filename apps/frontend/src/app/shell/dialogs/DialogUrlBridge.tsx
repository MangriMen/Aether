import { useDialogBackGuard } from '@/shared/dialogs';

import { useCreateInstanceDialogUrlBridge } from './useCreateInstanceDialogUrlBridge';
import { useInstanceSettingsDialogUrlBridge } from './useInstanceSettingsDialogUrlBridge';
import { useSettingsDialogUrlBridge } from './useSettingsDialogUrlBridge';

export const DialogUrlBridge = () => {
  useCreateInstanceDialogUrlBridge();
  useSettingsDialogUrlBridge();
  useInstanceSettingsDialogUrlBridge();
  useDialogBackGuard();

  return null;
};
