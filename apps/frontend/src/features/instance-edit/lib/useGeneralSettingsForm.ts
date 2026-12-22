import type { FormStore } from '@formisch/solid/v2';
import type { Accessor } from 'solid-js';

import { createForm, setInput } from '@formisch/solid/v2';

import { createFieldSync } from '@/features/instance-settings';

import {
  GeneralSettingsSchema,
  type GeneralSettingsSchemaInput,
} from '../model/generalSettingsSchema';

export const useGeneralSettingsForm = () => {
  const form = createForm({ schema: GeneralSettingsSchema });
  return form;
};

export const useResetGeneralSettingsFormValues = (
  form: FormStore<typeof GeneralSettingsSchema>,
  initialValues: Accessor<Partial<GeneralSettingsSchemaInput> | undefined>,
) =>
  createFieldSync(
    () => initialValues()?.name,
    (name) => setInput(form, { path: ['name'], input: name }),
  );
