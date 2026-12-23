import type { Accessor } from 'solid-js';

import { createMemo } from 'solid-js';

import type { EditInstance, Instance } from '@/features/instance';
import type { WindowSettingsSchemaOutput } from '@/features/instance-settings';

import { isEditInstanceSettingsEmpty } from '@/features/instance';
import {
  defaultInstanceSettingsToWindowSettingsValues,
  type DefaultInstanceSettings,
} from '@/features/instance-defaults';
import { createSettingsHandler } from '@/features/instance-settings';

import {
  instanceSettingsToWindowSettingsValues,
  windowSettingsValuesToEditInstanceSettings,
} from '../model/instanceSettingsConverter';

export interface UseWindowSettingsHandler {
  instance: Accessor<Instance>;
  editInstance: Accessor<
    (args: { id: string; edit: EditInstance }) => Promise<unknown>
  >;
  defaultSettings?: Accessor<DefaultInstanceSettings | undefined>;
}

export const useWindowSettingsHandler = ({
  instance,
  defaultSettings,
  editInstance,
}: UseWindowSettingsHandler) => {
  const defaultValues = createMemo(() =>
    defaultInstanceSettingsToWindowSettingsValues(defaultSettings?.()),
  );

  const handler = createSettingsHandler({
    settings: instance,
    toValues: instanceSettingsToWindowSettingsValues,
    toEdit: (values: Partial<WindowSettingsSchemaOutput>, current) =>
      windowSettingsValuesToEditInstanceSettings(current, values),
    isEmpty: isEditInstanceSettingsEmpty,
    save: (edit) => editInstance()({ id: instance().id, edit }),
  });

  return { ...handler, defaultValues };
};
