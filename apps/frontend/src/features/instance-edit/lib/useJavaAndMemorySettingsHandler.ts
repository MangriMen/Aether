import type { Accessor } from 'solid-js';

import { createMemo } from 'solid-js';

import {
  type EditInstance,
  isEditInstanceSettingsEmpty,
  type Instance,
} from '@/features/instance';
import {
  defaultInstanceSettingsToJavaAndMemorySettingsValues,
  type DefaultInstanceSettings,
} from '@/features/instance-defaults';
import { createSettingsHandler } from '@/features/instance-settings';

import {
  instanceSettingsToJavaAndMemorySettingsValues,
  javaAndMemorySettingsValuesToEditInstanceSettings,
} from '../model/instanceSettingsConverter';

export interface UseJavaAndMemorySettingsHandler {
  instance: Accessor<Instance>;
  editInstance: Accessor<
    (args: { id: string; edit: EditInstance }) => Promise<unknown>
  >;
  defaultSettings?: Accessor<DefaultInstanceSettings | undefined>;
}

export const useJavaAndMemorySettingsHandler = ({
  instance,
  defaultSettings,
  editInstance,
}: UseJavaAndMemorySettingsHandler) => {
  const defaultValues = createMemo(() =>
    defaultInstanceSettingsToJavaAndMemorySettingsValues(defaultSettings?.()),
  );

  const handler = createSettingsHandler({
    settings: instance,
    toValues: instanceSettingsToJavaAndMemorySettingsValues,
    toEdit: javaAndMemorySettingsValuesToEditInstanceSettings,
    isEmpty: isEditInstanceSettingsEmpty,
    save: (edit) => editInstance()({ id: instance().id, edit }),
  });

  return { ...handler, defaultValues };
};
