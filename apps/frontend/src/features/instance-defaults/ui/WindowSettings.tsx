import { omit } from 'solid-js';

import type { WindowSettingsFormProps } from '@/features/instance-settings';

import { WindowSettingsForm } from '@/features/instance-settings';

import type { DefaultInstanceSettings } from '../model/defaultInstanceSettings';

import { useDefaultWindowSettingsHandler } from '../lib/useDefaultWindowSettingsHandler';

export type WindowSettingsProps = Omit<
  WindowSettingsFormProps,
  'initialValues' | 'onChangePartial'
> & { settings: DefaultInstanceSettings };

export const WindowSettings = (props: WindowSettingsProps) => {
  const others = omit(props, 'settings');

  const { initialValues, onChange } = useDefaultWindowSettingsHandler(
    () => props.settings,
  );

  return (
    <WindowSettingsForm
      initialValues={initialValues}
      onChangePartial={onChange}
      {...others}
    />
  );
};
