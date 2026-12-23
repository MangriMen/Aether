import { useDialogBackGuard } from '@/shared/dialogs';

import { useInstanceSettingsDialogUrlBridge } from './useInstanceSettingsDialogUrlBridge';
import { useSettingsDialogUrlBridge } from './useSettingsDialogUrlBridge';

export const DialogUrlBridge = () => {
  useSettingsDialogUrlBridge();
  useInstanceSettingsDialogUrlBridge();
  useDialogBackGuard();

  return null;
};
