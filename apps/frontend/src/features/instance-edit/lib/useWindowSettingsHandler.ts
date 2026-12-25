import { defaultInstanceSettingsToWindowSettingsValues } from '@/features/instance-defaults';
import { type WindowSettingsSchemaOutput } from '@/features/instance-settings';

import {
  instanceSettingsToWindowSettingsValues,
  windowSettingsValuesToEditInstanceSettings,
} from '../model/instanceSettingsConverter';
import {
  createInstanceSettingsHandler,
  type InstanceSettingsHandlerProps,
} from './createInstanceSettingsHandler';

export const useWindowSettingsHandler = (props: InstanceSettingsHandlerProps) =>
  createInstanceSettingsHandler({
    ...props,
    toValues: instanceSettingsToWindowSettingsValues,
    toEdit: (values: Partial<WindowSettingsSchemaOutput>, current) =>
      windowSettingsValuesToEditInstanceSettings(current, values),
    toDefaultValues: defaultInstanceSettingsToWindowSettingsValues,
  });
