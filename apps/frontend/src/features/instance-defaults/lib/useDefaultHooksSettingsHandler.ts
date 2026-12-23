import type { Accessor } from 'solid-js';

import { createSettingsHandler } from '@/features/instance-settings';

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

  return createSettingsHandler({
    settings,
    toValues: defaultInstanceSettingsToHooksSettingsValues,
    toEdit: hooksSettingsValuesToEditDefaultInstanceSettings,
    isEmpty: isEditDefaultInstanceSettingsEmpty,
    save: (edit) => editSettings.mutate(edit),
  });
};
