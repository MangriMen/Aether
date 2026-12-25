import { defaultInstanceSettingsToJavaAndMemorySettingsValues } from '@/features/instance-defaults';

import {
  instanceSettingsToJavaAndMemorySettingsValues,
  javaAndMemorySettingsValuesToEditInstanceSettings,
} from '../model/instanceSettingsConverter';
import {
  createInstanceSettingsHandler,
  type InstanceSettingsHandlerProps,
} from './createInstanceSettingsHandler';

export const useJavaAndMemorySettingsHandler = (
  props: InstanceSettingsHandlerProps,
) =>
  createInstanceSettingsHandler({
    ...props,
    toValues: instanceSettingsToJavaAndMemorySettingsValues,
    toEdit: javaAndMemorySettingsValuesToEditInstanceSettings,
    toDefaultValues: defaultInstanceSettingsToJavaAndMemorySettingsValues,
  });
