import { createMemo, type Accessor } from 'solid-js';

import type { JavaAndMemorySettingsSchemaOutput } from '@/features/instance-settings';

import { useEditDefaultInstanceSettings } from '../api/defaultInstanceSettingsQueries';
import {
  isEditDefaultInstanceSettingsEmpty,
  type DefaultInstanceSettings,
} from '../model/defaultInstanceSettings';
import {
  defaultInstanceSettingsToJavaAndMemorySettingsValues,
  javaAndMemorySettingsValuesToEditDefaultInstanceSettings,
} from '../model/defaultInstanceSettingsConverter';

export const useDefaultJavaAndMemorySettingsHandler = (
  settings: Accessor<DefaultInstanceSettings>,
) => {
  const editSettings = useEditDefaultInstanceSettings();

  const initialValues = createMemo(() =>
    defaultInstanceSettingsToJavaAndMemorySettingsValues(settings()),
  );

  // The form handles a failed save: it logs it and puts the stored values back.
  const onChange = async (
    values: Partial<JavaAndMemorySettingsSchemaOutput>,
  ) => {
    const dto =
      javaAndMemorySettingsValuesToEditDefaultInstanceSettings(values);

    if (isEditDefaultInstanceSettingsEmpty(dto)) {
      return;
    }

    await editSettings.mutate(dto);
  };

  return { initialValues, onChange };
};
