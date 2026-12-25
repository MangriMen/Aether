import type { JSX } from '@solidjs/web';

import { FieldArray, type FormStore } from '@formisch/solid/v2';
import { For } from 'solid-js';

import type {
  PluginSettingsSchema,
  PluginSettingsSchemaInput,
} from '../model/pluginSettingsSchema';

export interface FieldArrayForProps {
  of: FormStore<typeof PluginSettingsSchema>;
  name: keyof PluginSettingsSchemaInput;
  children: (props: { index: () => number }) => JSX.Element;
}

export const FieldArrayFor = (props: FieldArrayForProps) => {
  return (
    <FieldArray of={props.of} path={[props.name]}>
      {(fieldArray) => (
        <For each={fieldArray.items}>
          {(_, getIndex) => props.children({ index: getIndex })}
        </For>
      )}
    </FieldArray>
  );
};
