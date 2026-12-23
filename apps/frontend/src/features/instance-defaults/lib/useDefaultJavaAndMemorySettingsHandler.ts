import type { Accessor } from 'solid-js';

import { createSettingsHandler } from '@/features/instance-settings';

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

  return createSettingsHandler({
    settings,
    toValues: defaultInstanceSettingsToJavaAndMemorySettingsValues,
    toEdit: javaAndMemorySettingsValuesToEditDefaultInstanceSettings,
    isEmpty: isEditDefaultInstanceSettingsEmpty,
    save: (edit) => editSettings.mutate(edit),
  });
};
