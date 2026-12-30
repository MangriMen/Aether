import { type Component } from 'solid-js';

import type { SettingsPaneProps } from '@/shared/settings-layout';

import { useTranslation } from '@/shared/i18n';
import { SettingsGroup, SettingsPane } from '@/shared/settings-layout';

import { useDefaultInstanceSettings } from '../api/defaultInstanceSettingsQueries';
import { DefaultInstanceSettingsBoundary } from './DefaultInstanceSettingsBoundary';
import { HooksSettings } from './HooksSettings';
import { JavaAndMemorySettings } from './JavaAndMemorySettings';
import { WindowSettings } from './WindowSettings';

export type DefaultInstanceSettingsPaneProps = SettingsPaneProps;

export const DefaultInstanceSettingsPane: Component<
  DefaultInstanceSettingsPaneProps
> = (props) => {
  const [{ t }] = useTranslation();

  const settings = useDefaultInstanceSettings();

  return (
    <SettingsPane label={t('settings.tab.defaultInstanceSettings')} {...props}>
      {/* The forms take the stored values once, as they mount: they wait for them here. */}
      <DefaultInstanceSettingsBoundary query={settings} skeletonCount={3}>
        {(stored) => (
          <SettingsGroup>
            <WindowSettings class='p-4' settings={stored()} />
            <JavaAndMemorySettings class='p-4' settings={stored()} />
            <HooksSettings class='p-4' settings={stored()} />
          </SettingsGroup>
        )}
      </DefaultInstanceSettingsBoundary>
    </SettingsPane>
  );
};
