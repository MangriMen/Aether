import { type Component, omit } from 'solid-js';

import { JavaAndMemorySettingsForm } from '@/features/instance-settings';

import type { InstanceSettingsTabProps } from '../model/instanceSettingsTabs';

import { useJavaAndMemorySettingsHandler } from '../lib/useJavaAndMemorySettingsHandler';

export type JavaAndMemoryTabProps = InstanceSettingsTabProps & {
  class?: string;
};

export const JavaAndMemoryTab: Component<JavaAndMemoryTabProps> = (props) => {
  const others = omit(props, 'instance', 'editInstance', 'defaultSettings');

  const { initialValues, defaultValues, onChange } =
    useJavaAndMemorySettingsHandler({
      instance: () => props.instance,
      defaultSettings: () => props.defaultSettings,
      editInstance: () => props.editInstance,
    });

  return (
    <JavaAndMemorySettingsForm
      overridable
      initialValues={initialValues}
      defaultValues={defaultValues}
      onChangePartial={onChange}
      {...others}
    />
  );
};
