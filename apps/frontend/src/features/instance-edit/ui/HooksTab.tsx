import { type Component, omit } from 'solid-js';

import { HooksSettingsForm } from '@/features/instance-settings';
import { SettingsGroup } from '@/shared/settings-layout';

import { useHooksSettingsHandler } from '../lib/useHooksSettingsHandler';
import {
  INSTANCE_SETTINGS_TAB_PROP_KEYS,
  type InstanceSettingsTabProps,
} from '../model/instanceSettingsTabProps';

export type HooksTabProps = InstanceSettingsTabProps & { class?: string };

export const HooksTab: Component<HooksTabProps> = (props) => {
  const others = omit(props, ...INSTANCE_SETTINGS_TAB_PROP_KEYS);

  const { initialValues, defaultValues, onChange } = useHooksSettingsHandler({
    instance: () => props.instance,
    editInstance: (args) => props.editInstance(args),
    defaultSettings: () => props.defaultSettings,
  });

  return (
    <SettingsGroup>
      <HooksSettingsForm
        overridable
        initialValues={initialValues}
        defaultValues={defaultValues}
        onChangePartial={onChange}
        {...others}
      />
    </SettingsGroup>
  );
};
