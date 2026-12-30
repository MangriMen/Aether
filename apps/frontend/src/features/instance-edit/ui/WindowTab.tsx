import type { Component } from 'solid-js';

import { omit } from 'solid-js';

import { WindowSettingsForm } from '@/features/instance-settings';
import { SettingsGroup } from '@/shared/settings-layout';

import { useWindowSettingsHandler } from '../lib/useWindowSettingsHandler';
import {
  INSTANCE_SETTINGS_TAB_PROP_KEYS,
  type InstanceSettingsTabProps,
} from '../model/instanceSettingsTabProps';

export type WindowTabProps = InstanceSettingsTabProps & { class?: string };

export const WindowTab: Component<WindowTabProps> = (props) => {
  const others = omit(props, ...INSTANCE_SETTINGS_TAB_PROP_KEYS);

  const { initialValues, defaultValues, onChange } = useWindowSettingsHandler({
    instance: () => props.instance,
    defaultSettings: () => props.defaultSettings,
    editInstance: (args) => props.editInstance(args),
  });

  return (
    <SettingsGroup>
      <WindowSettingsForm
        overridable
        initialValues={initialValues}
        defaultValues={defaultValues}
        onChangePartial={onChange}
        {...others}
      />
    </SettingsGroup>
  );
};
