import type { Accessor } from 'solid-js';

import { createMemo } from 'solid-js';

import {
  type EditInstance,
  isEditInstanceSettingsEmpty,
  type Instance,
} from '@/features/instance';
import { type DefaultInstanceSettings } from '@/features/instance-defaults';
import { createSettingsHandler } from '@/features/instance-settings';

export interface InstanceSettingsHandlerProps {
  instance: Accessor<Instance>;
  editInstance: (args: { id: string; edit: EditInstance }) => Promise<unknown>;
  defaultSettings?: Accessor<DefaultInstanceSettings | undefined>;
}

export interface InstanceSettingsConverters<TInitial, TValues, TDefaults> {
  toValues: (instance: Instance) => TInitial;
  toEdit: (values: Partial<TValues>, instance: Instance) => EditInstance;
  toDefaultValues: (settings?: DefaultInstanceSettings) => TDefaults;
}

/** A settings handler of one instance, with the global defaults it falls back to. */
export const createInstanceSettingsHandler = <TInitial, TValues, TDefaults>({
  instance,
  editInstance,
  defaultSettings,
  toValues,
  toEdit,
  toDefaultValues,
}: InstanceSettingsHandlerProps &
  InstanceSettingsConverters<TInitial, TValues, TDefaults>) => {
  const defaultValues = createMemo(() => toDefaultValues(defaultSettings?.()));

  const handler = createSettingsHandler({
    settings: instance,
    toValues,
    toEdit,
    isEmpty: isEditInstanceSettingsEmpty,
    save: (edit) => editInstance({ id: instance().id, edit }),
  });

  return { ...handler, defaultValues };
};
