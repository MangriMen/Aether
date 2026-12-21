import { createMemo, type Accessor } from 'solid-js';

import type { HooksSettingsSchemaOutput } from '@/features/instance-settings';

import { useEditDefaultInstanceSettings } from '../api/defaultInstanceSettingsQueries';
import {
  isEditDefaultInstanceSettingsEmpty,
  type DefaultInstanceSettings,
} from '../model/defaultInstanceSettings';
import {
  defaultInstanceSettingsToHooksSettingsValues,
  hooksSettingsValuesToEditDefaultInstanceSettings,
} from '../model/defaultInstanceSettingsConverter';

export const useDefaultHooksSettingsHandler = (
  settings: Accessor<DefaultInstanceSettings>,
) => {
  const editSettings = useEditDefaultInstanceSettings();

  const initialValues = createMemo(() =>
    defaultInstanceSettingsToHooksSettingsValues(settings()),
  );

  // The form handles a failed save: it logs it and puts the stored values back.
  const onChange = async (values: Partial<HooksSettingsSchemaOutput>) => {
    const dto = hooksSettingsValuesToEditDefaultInstanceSettings(values);

    if (isEditDefaultInstanceSettingsEmpty(dto)) {
      return;
    }

    await editSettings.mutate(dto);
  };

  return { initialValues, onChange };
};
