import { platform } from '@tauri-apps/plugin-os';
import { Show, type Component } from 'solid-js';

import type { SettingsPaneProps } from '@/shared/settings-layout';

import { useTranslation } from '@/shared/i18n';
import { SettingsPane, SettingsSection } from '@/shared/settings-layout';

import { ChangeLanguageEntry } from './ChangeLanguageEntry';
import { DisableAnimationsEntry } from './DisableAnimationsEntry';
import { InstallStyleEntry } from './InstallStyleEntry';
import { IslandMotionEntry } from './IslandMotionEntry';
import { PageFlightsEntry } from './PageFlightsEntry';
import { SelectActionOnInstanceLaunchEntry } from './SelectActionOnInstanceLaunchEntry';
import { ThemeEntry } from './ThemeEntry';
import { UiFontEntry } from './UiFontEntry';
import { WindowTransparencyEntry } from './WindowTransparencyEntry';

export type AppearancePaneProps = SettingsPaneProps;

export const AppearancePane: Component<AppearancePaneProps> = (props) => {
  const [{ t }] = useTranslation();

  return (
    <SettingsPane
      label={t('settings.tab.appearance')}
      // Wider than inside a group, so that a heading reads as belonging to the rows under it.
      childrenWrapperClass='gap-5'
      {...props}
    >
      <SettingsSection title={t('settings.appearanceGroup.look')}>
        <ThemeEntry />
        <UiFontEntry />
        <ChangeLanguageEntry />
      </SettingsSection>
      <SettingsSection title={t('settings.appearanceGroup.window')}>
        <WindowTransparencyEntry />
      </SettingsSection>
      <SettingsSection title={t('settings.appearanceGroup.motion')}>
        <DisableAnimationsEntry />
        {/* Elsewhere the flights are safe and always on. */}
        <Show when={platform() === 'linux'}>
          <PageFlightsEntry />
        </Show>
        <IslandMotionEntry />
        <InstallStyleEntry />
      </SettingsSection>
      <SettingsSection title={t('settings.appearanceGroup.gameLaunch')}>
        <SelectActionOnInstanceLaunchEntry />
      </SettingsSection>
    </SettingsPane>
  );
};
