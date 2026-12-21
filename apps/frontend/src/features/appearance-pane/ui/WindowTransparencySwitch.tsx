import { createSignal, type Accessor } from 'solid-js';

import type { KobalteDomProps } from '@/shared/ui-kit';

import { useEditAppSettings, type AppSettings } from '@/features/settings';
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

export const WindowTransparencySwitch = (
  props: Omit<KobalteDomProps<'div'>, 'onChange'>,
) => {
  const [isOpen, setIsOpen] = createSignal(false);

  const [{ t }] = useTranslation();
  const labelProps = useSettingsEntryLabel();

  const updateSettings = useEditAppSettings();

  const recreateWindow = useRecreateWindow();

  const handleSetTransparency = async (
    settings: Accessor<AppSettings>,
    enabled: boolean,
  ) => {
    // Read on the click: a refetch meanwhile still gives the current answer.
    const isActualTransparent = settings().isActualTransparent;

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
            onChange={(enabled) => handleSetTransparency(settings, enabled)}
            {...props}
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
