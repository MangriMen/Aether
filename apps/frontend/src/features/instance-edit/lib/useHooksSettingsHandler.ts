import { defaultInstanceSettingsToHooksSettingsValues } from '@/features/instance-defaults';

import {
  hooksSettingsValuesToEditInstanceSettings,
  instanceSettingsToHooksSettingsValues,
} from '../model/instanceSettingsConverter';
import {
  createInstanceSettingsHandler,
  type InstanceSettingsHandlerProps,
} from './createInstanceSettingsHandler';

export const useHooksSettingsHandler = (props: InstanceSettingsHandlerProps) =>
  createInstanceSettingsHandler({
    ...props,
    toValues: instanceSettingsToHooksSettingsValues,
    toEdit: hooksSettingsValuesToEditInstanceSettings,
    toDefaultValues: defaultInstanceSettingsToHooksSettingsValues,
  });
