import { createMemo, type Component } from 'solid-js';

import type { SettingsEntryProps } from '@/shared/settings-layout';
import type { Option } from '@/shared/ui-kit';

import {
  useEditAppSettings,
  type ActionOnInstanceLaunchType,
} from '@/features/settings';
import { useTranslation } from '@/shared/i18n';
import { SettingsEntry, SettingsSelect } from '@/shared/settings-layout';
import { Skeleton } from '@/shared/ui-kit';

import { AppSettingsBoundary } from './AppSettingsBoundary';

export type SelectActionOnInstanceLaunchEntryProps = SettingsEntryProps;

export const SelectActionOnInstanceLaunchEntry: Component<
  SelectActionOnInstanceLaunchEntryProps
> = (props) => {
  const [{ t }] = useTranslation();

  const options = createMemo<Option<ActionOnInstanceLaunchType>[]>(() => [
    { value: 'nothing', name: t('settings.doNothing') ?? 'doNothing' },
    { value: 'hide', name: t('settings.hide') ?? 'hide' },
    { value: 'close', name: t('settings.close') ?? 'close' },
  ]);

  const updateAppSettings = useEditAppSettings();

  return (
    <SettingsEntry
      title={t('settings.actionOnInstanceLaunch')}
      description={t('settings.actionOnInstanceLaunchDescription')}
      {...props}
    >
      <AppSettingsBoundary
        fallback={<Skeleton class='h-9 w-40 min-w-40 rounded-md' />}
      >
        {(settings) => (
          <SettingsSelect
            class='w-40 min-w-40'
            options={options()}
            value={settings().actionOnInstanceLaunch}
            onChange={(actionOnInstanceLaunch) =>
              void updateAppSettings.mutate({ actionOnInstanceLaunch })
            }
          />
        )}
      </AppSettingsBoundary>
    </SettingsEntry>
  );
};
