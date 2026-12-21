import { createMemo } from 'solid-js';

import type { WindowSettingsSchemaOutput } from '@/features/instance-settings';

import { loadedData } from '@/shared/query';

import {
  useDefaultInstanceSettings,
  useEditDefaultInstanceSettings,
} from '../api/defaultInstanceSettingsQueries';
import { isEditDefaultInstanceSettingsEmpty } from '../model/defaultInstanceSettings';
import {
  defaultInstanceSettingsToWindowSettingsValues,
  windowSettingsValuesToEditDefaultInstanceSettings,
} from '../model/defaultInstanceSettingsConverter';

export const useDefaultWindowSettingsHandler = () => {
  const settings = useDefaultInstanceSettings();
  const editSettings = useEditDefaultInstanceSettings();

  const initialValues = createMemo(() =>
    defaultInstanceSettingsToWindowSettingsValues(loadedData(settings)),
  );

  // The form handles a failed save: it logs it and puts the stored values back.
  const onChange = async (values: Partial<WindowSettingsSchemaOutput>) => {
    const current = loadedData(settings);

    if (!current) {
      return;
    }

    const dto = windowSettingsValuesToEditDefaultInstanceSettings(
      current,
      values,
    );

    if (isEditDefaultInstanceSettingsEmpty(dto)) {
      return;
    }

    await editSettings.mutate(dto);
  };

  return { initialValues, onChange };
};
