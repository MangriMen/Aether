import { useInstanceSettingsDialogUrlBridge } from './useInstanceSettingsDialogUrlBridge';
import { useSettingsDialogUrlBridge } from './useSettingsDialogUrlBridge';

export const DialogUrlBridge = () => {
  useSettingsDialogUrlBridge();
  useInstanceSettingsDialogUrlBridge();

  return null;
};
