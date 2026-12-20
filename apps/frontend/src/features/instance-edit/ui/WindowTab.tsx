import type { Component } from 'solid-js';

import { omit } from 'solid-js';

import { WindowSettingsForm } from '@/features/instance-settings';

import type { InstanceSettingsTabProps } from '../model/instanceSettingsTabs';

import { useWindowSettingsHandler } from '../lib/useWindowSettingsHandler';

export type WindowTabProps = InstanceSettingsTabProps & { class?: string };

export const WindowTab: Component<WindowTabProps> = (props) => {
  const others = omit(props, 'instance', 'editInstance', 'defaultSettings');

  const { initialValues, defaultValues, onChange } = useWindowSettingsHandler({
    instance: () => props.instance,
    defaultSettings: () => props.defaultSettings,
    editInstance: () => props.editInstance,
  });

  return (
    <WindowSettingsForm
      overridable
      initialValues={initialValues}
      defaultValues={defaultValues}
      onChangePartial={onChange}
      {...others}
    />
  );
};
