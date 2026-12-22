import type { Accessor } from 'solid-js';

import { createMemo } from 'solid-js';

import type {
  Instance,
  EditInstance,
  EditInstanceIcon,
} from '@/features/instance';

import { isEditInstanceEmpty } from '@/features/instance';

import type { GeneralSettingsSchemaOutput } from '../model/generalSettingsSchema';

import {
  generalSettingsValuesToEditInstance,
  instanceToGeneralSettingsValues,
} from '../model/instanceSettingsConverter';

export interface UseGeneralSettingsHandler {
  instance: Accessor<Instance>;
  editInstance: Accessor<
    (args: { id: string; edit: EditInstance }) => Promise<unknown>
  >;
  editInstanceIcon: Accessor<
    (editInstanceIcon: EditInstanceIcon) => Promise<unknown>
  >;
}

export const useGeneralSettingsHandler = ({
  instance,
  editInstance,
  editInstanceIcon,
}: UseGeneralSettingsHandler) => {
  const initialValues = createMemo(() =>
    instanceToGeneralSettingsValues(instance()),
  );

  // The form handles a failed rename: it puts the stored name back.
  const onChange = async (values: Partial<GeneralSettingsSchemaOutput>) => {
    if (values.icon !== undefined) {
      void editInstanceIcon()({
        instanceId: instance().id,
        iconPath: values.icon,
      });
    }

    const edit = generalSettingsValuesToEditInstance(values);

    if (isEditInstanceEmpty(edit)) {
      return;
    }

    await editInstance()({ id: instance().id, edit });
  };

  return { initialValues, onChange };
};
