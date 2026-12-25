import { useQueryClient } from '@tanstack/solid-query';
import { createMemo, type Accessor } from 'solid-js';

import {
  pluginsCache,
  type EditPluginSettings,
  type PluginMetadata,
  type PluginSettings,
} from '@/features/plugins';

import type {
  PluginSettingsSchemaInput,
  PluginSettingsSchemaOutput,
} from '../model/pluginSettingsSchema';

import {
  pluginSettingsToPluginSettingsValues,
  pluginSettingsValuesToEditPluginSettings,
} from '../model/pluginSettingsConverter';

export interface UsePluginSettingsHandler {
  pluginId: Accessor<PluginMetadata['id']>;
  pluginSettings: Accessor<PluginSettings | null | undefined>;
  editPluginSettings: Accessor<
    (args: {
      id: PluginMetadata['id'];
      editSettings: EditPluginSettings;
    }) => Promise<unknown>
  >;
}

export const usePluginSettingsHandler = ({
  pluginId,
  pluginSettings,
  editPluginSettings,
}: UsePluginSettingsHandler) => {
  const initialValues = createMemo(() =>
    pluginSettingsToPluginSettingsValues(pluginSettings()),
  );

  const queryClient = useQueryClient();

  /** Resolves to whether the settings were read back after the save. */
  const onChangePartial = async (values: PluginSettingsSchemaInput) => {
    const id = pluginId();

    await editPluginSettings()({
      id,
      editSettings: pluginSettingsValuesToEditPluginSettings(values),
    });

    return !pluginsCache.getData.settingsReadFailed(queryClient, id);
  };

  const onSubmit = (values: PluginSettingsSchemaOutput) =>
    onChangePartial(values);

  return { initialValues, onChangePartial, onSubmit };
};
