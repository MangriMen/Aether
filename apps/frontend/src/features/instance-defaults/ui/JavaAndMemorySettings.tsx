import { omit } from 'solid-js';

import type { JavaAndMemorySettingsFormProps } from '@/features/instance-settings';

import { JavaAndMemorySettingsForm } from '@/features/instance-settings';

import type { DefaultInstanceSettings } from '../model/defaultInstanceSettings';

import { useDefaultJavaAndMemorySettingsHandler } from '../lib/useDefaultJavaAndMemorySettingsHandler';

export type JavaAndMemorySettingsProps = Omit<
  JavaAndMemorySettingsFormProps,
  'initialValues' | 'onChangePartial'
> & { settings: DefaultInstanceSettings };

export const JavaAndMemorySettings = (props: JavaAndMemorySettingsProps) => {
  const others = omit(props, 'settings');

  const { initialValues, onChange } = useDefaultJavaAndMemorySettingsHandler(
    () => props.settings,
  );

  return (
    <JavaAndMemorySettingsForm
      initialValues={initialValues}
      onChangePartial={onChange}
      {...others}
    />
  );
};
