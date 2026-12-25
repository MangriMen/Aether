import type { FormStore } from '@formisch/solid/v2';
import type { Accessor } from 'solid-js';

import { createForm, setInput } from '@formisch/solid/v2';
import { createEffect, untrack } from 'solid-js';

import {
  PluginSettingsSchema,
  type PluginSettingsSchemaInput,
} from '../model/pluginSettingsSchema';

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
    () => [form, initialValues()] as const,
    ([_formInstance, initial]) => {
      if (initial) {
        setInput(form, { input: initial });
      }
    },
  );

  /**
   * Puts the saved entries back. The effect above is silent when a save leaves the settings as
   * they were: a refused one, or one the core wrote down unchanged.
   */
  return () => {
    const saved = untrack(initialValues);

    if (saved) {
      setInput(form, { input: saved });
    }
  };
};
