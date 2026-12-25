import { defaultInstanceSettingsToWindowSettingsValues } from '@/features/instance-defaults';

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
    toEdit: windowSettingsValuesToEditInstanceSettings,
    toDefaultValues: defaultInstanceSettingsToWindowSettingsValues,
  });
