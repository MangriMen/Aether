import { createSignal } from 'solid-js';

import { useEditAppSettings } from '@/features/settings';
import { useTranslation } from '@/shared/i18n';
import { logError } from '@/shared/log';
import { useSettingsEntryLabel } from '@/shared/settings-layout';
import {
  CombinedDialog,
  Skeleton,
  Switch,
  SwitchControl,
  SwitchThumb,
} from '@/shared/ui-kit';

import { useRecreateWindow } from '../api/useRecreateWindow';
import { AppSettingsBoundary } from './AppSettingsBoundary';

export const WindowTransparencySwitch = () => {
  const [isOpen, setIsOpen] = createSignal(false);

  const [{ t }] = useTranslation();
  const labelProps = useSettingsEntryLabel();

  const updateSettings = useEditAppSettings();

  const recreateWindow = useRecreateWindow();

  const handleSetTransparency = async (
    enabled: boolean,
    isActualTransparent: boolean,
  ) => {
    try {
      await updateSettings.mutate({
        transparent: enabled,
      });
    } catch (error) {
      // The mutation shows the toast; no restart is offered for an unsaved setting.
      logError('Failed to save the transparency setting:', error);
      return;
    }

    if (isActualTransparent !== enabled) {
      setIsOpen(true);
    }
  };

  const handleOk = (e: MouseEvent) => {
    e.stopPropagation();
    recreateWindow.mutate().catch(logError);
  };

  const handleCancel = (e: MouseEvent) => {
    e.stopPropagation();
    setIsOpen(false);
  };

  return (
    <>
      <AppSettingsBoundary
        fallback={<Skeleton class='h-6 w-11 rounded-full' />}
      >
        {(settings) => (
          <Switch
            checked={settings().transparent}
            // Read on the click: a refetch meanwhile still gives the current answer.
            onChange={(enabled) =>
              handleSetTransparency(enabled, settings().isActualTransparent)
            }
          >
            <SwitchControl {...labelProps}>
              <SwitchThumb />
            </SwitchControl>
          </Switch>
        )}
      </AppSettingsBoundary>
      <CombinedDialog
        open={isOpen()}
        onOpenChange={setIsOpen}
        onOk={handleOk}
        onCancel={handleCancel}
        buttonOkText={t('settings.windowTransparencyDialog.ok')}
        buttonCancelText={t('settings.windowTransparencyDialog.later')}
        header={t('settings.windowTransparencyDialog.header')}
        description={t('settings.windowTransparencyDialog.description')}
      />
    </>
  );
};
