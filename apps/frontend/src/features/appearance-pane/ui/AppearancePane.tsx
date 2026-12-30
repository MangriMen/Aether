import { type Component } from 'solid-js';

import type { SettingsPaneProps } from '@/shared/settings-layout';

import { useTranslation } from '@/shared/i18n';
import { SettingsGroup, SettingsPane } from '@/shared/settings-layout';

import { ChangeLanguageEntry } from './ChangeLanguageEntry';
import { DisableAnimationsEntry } from './DisableAnimationsEntry';
import { InstallStyleEntry } from './InstallStyleEntry';
import { IslandMotionEntry } from './IslandMotionEntry';
import { SelectActionOnInstanceLaunchEntry } from './SelectActionOnInstanceLaunchEntry';
import { ThemeEntry } from './ThemeEntry';
import { UiFontEntry } from './UiFontEntry';
import { WindowTransparencyEntry } from './WindowTransparencyEntry';

export type AppearancePaneProps = SettingsPaneProps;

export const AppearancePane: Component<AppearancePaneProps> = (props) => {
  const [{ t }] = useTranslation();

  return (
    <SettingsPane label={t('settings.tab.appearance')} {...props}>
      <SettingsGroup>
        <ThemeEntry />
        <WindowTransparencyEntry />
        <UiFontEntry />
        <DisableAnimationsEntry />
        <IslandMotionEntry />
        <InstallStyleEntry />
        <SelectActionOnInstanceLaunchEntry />
        <ChangeLanguageEntry />
      </SettingsGroup>
    </SettingsPane>
  );
};
