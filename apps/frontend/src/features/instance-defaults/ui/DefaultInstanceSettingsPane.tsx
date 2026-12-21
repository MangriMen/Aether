import { type Component } from 'solid-js';

import type { SettingsPaneProps } from '@/shared/settings-layout';

import { useTranslation } from '@/shared/i18n';
import { SettingsPane } from '@/shared/settings-layout';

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
          <>
            <WindowSettings
              class='rounded-md bg-card/card p-4 border'
              settings={stored()}
            />
            <JavaAndMemorySettings
              class='rounded-md bg-card/card p-4 border'
              settings={stored()}
            />
            <HooksSettings
              class='rounded-md bg-card/card p-4 border'
              settings={stored()}
            />
          </>
        )}
      </DefaultInstanceSettingsBoundary>
    </SettingsPane>
  );
};
