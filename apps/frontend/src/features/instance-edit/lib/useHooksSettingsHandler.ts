import type { Accessor } from 'solid-js';

import { createMemo } from 'solid-js';

import {
  type EditInstance,
  isEditInstanceSettingsEmpty,
  type Instance,
} from '@/features/instance';
import {
  defaultInstanceSettingsToHooksSettingsValues,
  type DefaultInstanceSettings,
} from '@/features/instance-defaults';
import { createSettingsHandler } from '@/features/instance-settings';

import {
  hooksSettingsValuesToEditInstanceSettings,
  instanceSettingsToHooksSettingsValues,
} from '../model/instanceSettingsConverter';

export interface UseHooksSettingsHandler {
  instance: Accessor<Instance>;
  editInstance: Accessor<
    (args: { id: string; edit: EditInstance }) => Promise<unknown>
  >;
  defaultSettings?: Accessor<DefaultInstanceSettings | undefined>;
}

export const useHooksSettingsHandler = ({
  instance,
  defaultSettings,
  editInstance,
}: UseHooksSettingsHandler) => {
  const defaultValues = createMemo(() =>
    defaultInstanceSettingsToHooksSettingsValues(defaultSettings?.()),
  );

  const handler = createSettingsHandler({
    settings: instance,
    toValues: instanceSettingsToHooksSettingsValues,
    toEdit: hooksSettingsValuesToEditInstanceSettings,
    isEmpty: isEditInstanceSettingsEmpty,
    save: (edit) => editInstance()({ id: instance().id, edit }),
  });

  return { ...handler, defaultValues };
};
