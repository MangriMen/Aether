import type { Component } from 'solid-js';

import type { SettingsEntryProps } from '@/shared/settings-layout';

import {
  useEditAppSettings,
  type ActionOnInstanceLaunchType,
} from '@/features/settings';
import { useTranslation } from '@/shared/i18n';
import { logError } from '@/shared/log';
import { SettingsEntry, useSettingsEntryLabel } from '@/shared/settings-layout';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  type Option,
} from '@/shared/ui-kit';

import { AppSettingsBoundary } from './AppSettingsBoundary';

export type SelectActionOnInstanceLaunchEntryProps = SettingsEntryProps;

type ActionOnInstanceLaunchName = 'doNothing' | 'hide' | 'close';
type ActionOnInstanceLaunchOption = Option<
  ActionOnInstanceLaunchType,
  ActionOnInstanceLaunchName
>;

const ACTION_ON_INSTANCE_LAUNCH_OPTIONS: ActionOnInstanceLaunchOption[] = [
  { value: 'nothing', name: 'doNothing' },
  { value: 'hide', name: 'hide' },
  { value: 'close', name: 'close' },
];

export const SelectActionOnInstanceLaunchEntry: Component<
  SelectActionOnInstanceLaunchEntryProps
> = (props) => {
  const [{ t }] = useTranslation();

  const currentOption = (action: ActionOnInstanceLaunchType) =>
    ACTION_ON_INSTANCE_LAUNCH_OPTIONS.find((option) => option.value === action);

  const updateAppSettings = useEditAppSettings();

  const handleChangeActionOnInstanceLaunch = async (
    value: Option<ActionOnInstanceLaunchType> | null,
  ) => {
    if (!value) {
      return;
    }

    try {
      await updateAppSettings.mutate({
        actionOnInstanceLaunch: value.value,
      });
    } catch (error) {
      logError('Failed to save the launch action:', error);
    }
  };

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
          <Select
            class='w-40 min-w-40'
            multiple={false}
            options={ACTION_ON_INSTANCE_LAUNCH_OPTIONS}
            optionValue='value'
            optionTextValue='name'
            value={currentOption(settings().actionOnInstanceLaunch)}
            onChange={handleChangeActionOnInstanceLaunch}
            itemComponent={(props) => (
              <SelectItem item={props.item}>
                {t(
                  `settings.${props.item.textValue as ActionOnInstanceLaunchName}`,
                )}
              </SelectItem>
            )}
          >
            {/* Under the entry: its title labels the select. */}
            <SelectTrigger {...useSettingsEntryLabel()}>
              <SelectValue<ActionOnInstanceLaunchOption>>
                {(state) => t(`settings.${state.selectedOption().name}`)}
              </SelectValue>
            </SelectTrigger>
            <SelectContent />
          </Select>
        )}
      </AppSettingsBoundary>
    </SettingsEntry>
  );
};
