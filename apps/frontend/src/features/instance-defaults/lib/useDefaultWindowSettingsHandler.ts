import { createMemo, type Accessor } from 'solid-js';

import type { WindowSettingsSchemaOutput } from '@/features/instance-settings';

import { useEditDefaultInstanceSettings } from '../api/defaultInstanceSettingsQueries';
import {
  isEditDefaultInstanceSettingsEmpty,
  type DefaultInstanceSettings,
} from '../model/defaultInstanceSettings';
import {
  defaultInstanceSettingsToWindowSettingsValues,
  windowSettingsValuesToEditDefaultInstanceSettings,
} from '../model/defaultInstanceSettingsConverter';

export const useDefaultWindowSettingsHandler = (
  settings: Accessor<DefaultInstanceSettings>,
) => {
  const editSettings = useEditDefaultInstanceSettings();

  const initialValues = createMemo(() =>
    defaultInstanceSettingsToWindowSettingsValues(settings()),
  );

  // The form handles a failed save: it logs it and puts the stored values back.
  const onChange = async (values: Partial<WindowSettingsSchemaOutput>) => {
    const dto = windowSettingsValuesToEditDefaultInstanceSettings(
      settings(),
      values,
    );

    if (isEditDefaultInstanceSettingsEmpty(dto)) {
      return;
    }

    await editSettings.mutate(dto);
  };

  return { initialValues, onChange };
};
