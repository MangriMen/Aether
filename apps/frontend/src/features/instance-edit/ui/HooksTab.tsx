import { type Component, omit } from 'solid-js';

import { HooksSettingsForm } from '@/features/instance-settings';

import type { InstanceSettingsTabProps } from '../model/instanceSettingsTabs';

import { useHooksSettingsHandler } from '../lib/useHooksSettingsHandler';

export type HooksTabProps = InstanceSettingsTabProps & { class?: string };

export const HooksTab: Component<HooksTabProps> = (props) => {
  const others = omit(props, 'instance', 'editInstance', 'defaultSettings');

  const { initialValues, defaultValues, onChange } = useHooksSettingsHandler({
    instance: () => props.instance,
    editInstance: () => props.editInstance,
    defaultSettings: () => props.defaultSettings,
  });

  return (
    <HooksSettingsForm
      overridable
      initialValues={initialValues}
      defaultValues={defaultValues}
      onChangePartial={onChange}
      {...others}
    />
  );
};
