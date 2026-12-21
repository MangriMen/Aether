import type { Component } from 'solid-js';

import { createMemo } from 'solid-js';

import type { SettingsEntryProps } from '@/shared/settings-layout';

import {
  useAppSettings,
  useEditAppSettings,
  type ActionOnInstanceLaunchType,
} from '@/features/settings';
import { useTranslation } from '@/shared/i18n';
import { logError } from '@/shared/log';
import { loadedData } from '@/shared/query';
import { SettingsEntry, useSettingsEntryLabel } from '@/shared/settings-layout';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  type Option,
} from '@/shared/ui-kit';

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

  const appSettings = useAppSettings();

  const currentOption = createMemo(() =>
    ACTION_ON_INSTANCE_LAUNCH_OPTIONS.find(
      (option) =>
        option.value === loadedData(appSettings)?.actionOnInstanceLaunch,
    ),
  );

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
      <Select
        class='w-40 min-w-40'
        multiple={false}
        options={ACTION_ON_INSTANCE_LAUNCH_OPTIONS}
        optionValue='value'
        optionTextValue='name'
        value={currentOption()}
        onChange={handleChangeActionOnInstanceLaunch}
        itemComponent={(props) => (
          <SelectItem item={props.item}>
            {t(
              `settings.${props.item.textValue as ActionOnInstanceLaunchName}`,
            )}
          </SelectItem>
        )}
      >
        <SelectTrigger {...useSettingsEntryLabel()}>
          <SelectValue<ActionOnInstanceLaunchOption>>
            {(state) => t(`settings.${state.selectedOption().name}`)}
          </SelectValue>
        </SelectTrigger>
        <SelectContent />
      </Select>
    </SettingsEntry>
  );
};
