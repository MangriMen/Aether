import type { Accessor } from 'solid-js';

import type { WindowSettingsSchemaOutput } from '@/features/instance-settings';

import { createSettingsHandler } from '@/features/instance-settings';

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

  return createSettingsHandler({
    settings,
    toValues: defaultInstanceSettingsToWindowSettingsValues,
    toEdit: (values: Partial<WindowSettingsSchemaOutput>, current) =>
      windowSettingsValuesToEditDefaultInstanceSettings(current, values),
    isEmpty: isEditDefaultInstanceSettingsEmpty,
    save: (edit) => editSettings.mutate(edit),
  });
};
