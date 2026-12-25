import {
  envVarsToString,
  formValuesToWindow,
  launchArgsToString,
  stringToLaunchArgs,
  windowToFormValues,
  type HooksSettingsSchemaInput,
  type HooksSettingsSchemaOutput,
  type JavaAndMemorySettingsSchemaInput,
  type JavaAndMemorySettingsSchemaOutput,
  type WindowSettingsSchemaInput,
  type WindowSettingsSchemaOutput,
} from '@/features/instance-settings';

import {
  type DefaultInstanceSettings,
  type EditDefaultInstanceSettings,
} from './defaultInstanceSettings';

export const defaultInstanceSettingsToWindowSettingsValues = (
  settings: DefaultInstanceSettings | undefined,
): Partial<WindowSettingsSchemaInput> | undefined => {
  if (!settings) {
    return;
  }

  return windowToFormValues(settings.window);
};

export const defaultInstanceSettingsToJavaAndMemorySettingsValues = (
  settings: DefaultInstanceSettings | undefined,
): Partial<JavaAndMemorySettingsSchemaInput> | undefined => {
  if (!settings) {
    return;
  }

  const maximum = settings.memory.maximum;
  const launchArgs = settings.launchArgs;
  const envVars = settings.envVars;

  return {
    memory: {
      maximum,
    },
    launchArgs: launchArgsToString(launchArgs),
    envVars: envVarsToString(envVars),
  };
};

export const defaultInstanceSettingsToHooksSettingsValues = (
  settings: DefaultInstanceSettings | undefined,
): Partial<HooksSettingsSchemaInput> | undefined => {
  if (!settings) {
    return;
  }

  const { preLaunch, wrapper, postExit } = settings.hooks;

  return {
    preLaunch,
    wrapper,
    postExit,
  };
};

export const windowSettingsValuesToEditDefaultInstanceSettings = (
  settings: DefaultInstanceSettings,
  values: Partial<WindowSettingsSchemaOutput>,
): EditDefaultInstanceSettings => {
  const dto: EditDefaultInstanceSettings = {};

  const window = formValuesToWindow(settings.window, values);

  if (window) {
    dto.window = window;
  }

  return dto;
};

export const javaAndMemorySettingsValuesToEditDefaultInstanceSettings = (
  values: Partial<JavaAndMemorySettingsSchemaOutput>,
): EditDefaultInstanceSettings => {
  const dto: EditDefaultInstanceSettings = {};

  if (values.memory?.maximum !== undefined) {
    dto.memory = { maximum: values.memory.maximum };
  }

  if (values.launchArgs !== undefined) {
    dto.launchArgs = stringToLaunchArgs(values.launchArgs);
  }

  if (values.envVars !== undefined) {
    dto.envVars = values.envVars;
  }

  return dto;
};

export const hooksSettingsValuesToEditDefaultInstanceSettings = (
  values: Partial<HooksSettingsSchemaOutput>,
): EditDefaultInstanceSettings => {
  const dto: EditDefaultInstanceSettings = {};

  if (
    values.preLaunch !== undefined ||
    values.wrapper !== undefined ||
    values.postExit !== undefined
  ) {
    dto.hooks = {
      preLaunch: values.preLaunch,
      wrapper: values.wrapper,
      postExit: values.postExit,
    };
  }

  return dto;
};
