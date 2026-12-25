import { type Component, omit } from 'solid-js';

import { JavaAndMemorySettingsForm } from '@/features/instance-settings';

import { useJavaAndMemorySettingsHandler } from '../lib/useJavaAndMemorySettingsHandler';
import {
  INSTANCE_SETTINGS_TAB_PROP_KEYS,
  type InstanceSettingsTabProps,
} from '../model/instanceSettingsTabProps';

export type JavaAndMemoryTabProps = InstanceSettingsTabProps & {
  class?: string;
};

export const JavaAndMemoryTab: Component<JavaAndMemoryTabProps> = (props) => {
  const others = omit(props, ...INSTANCE_SETTINGS_TAB_PROP_KEYS);

  const { initialValues, defaultValues, onChange } =
    useJavaAndMemorySettingsHandler({
      instance: () => props.instance,
      defaultSettings: () => props.defaultSettings,
      editInstance: (args) => props.editInstance(args),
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
