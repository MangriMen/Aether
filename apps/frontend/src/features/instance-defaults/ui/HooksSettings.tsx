import { type Component, omit } from 'solid-js';

import {
  type HooksSettingsFormProps,
  HooksSettingsForm,
} from '@/features/instance-settings';

import type { DefaultInstanceSettings } from '../model/defaultInstanceSettings';

import { useDefaultHooksSettingsHandler } from '../lib/useDefaultHooksSettingsHandler';

export type HooksSettingsProps = Omit<
  HooksSettingsFormProps,
  'initialValues' | 'onChangePartial'
> & { settings: DefaultInstanceSettings };

export const HooksSettings: Component<HooksSettingsProps> = (props) => {
  const others = omit(props, 'settings');

  const { initialValues, onChange } = useDefaultHooksSettingsHandler(
    () => props.settings,
  );

  return (
    <HooksSettingsForm
      initialValues={initialValues}
      onChangePartial={onChange}
      {...others}
    />
  );
};
