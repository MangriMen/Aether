import type { FormStore } from '@formisch/solid/v2';
import type { Accessor } from 'solid-js';

import { createForm, setInput } from '@formisch/solid/v2';
import { createEffect, on, untrack } from 'solid-js';

import {
  PluginSettingsSchema,
  type PluginSettingsSchemaInput,
} from '../model/pluginSettingsValidation';

export const usePluginSettingsForm = () => {
  const form = createForm({
    schema: PluginSettingsSchema,
    initialInput: {
      allowedHosts: [],
      allowedPaths: [],
    },
  });

  return form;
};

export const useResetPluginSettingsFormValues = (
  form: FormStore<typeof PluginSettingsSchema>,
  initialValues: Accessor<Partial<PluginSettingsSchemaInput> | undefined>,
) => {
  createEffect(
    on([() => form, initialValues], ([_formInstance, initial]) => {
      if (initial) {
        untrack(() => {
          setInput(form, { input: initial });
        });
      }
    }),
  );
};
