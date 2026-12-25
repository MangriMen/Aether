import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { Field, getInput, type FormStore } from '@formisch/solid/v2';
import { omit } from 'solid-js';

import { cn } from '@/shared/utils';

import type {
  PluginSettingsSchema,
  PluginSettingsSchemaInput,
} from '../model/pluginSettingsSchema';

import { useCustomItemsEditing } from '../lib/useCustomItemsEditing';
import { getEditableAllowedItemArrayProps } from '../model/getEditableAllowedItemArrayProps';
import { AddNewItem } from './AddNewItem';
import { AllowedHost } from './AllowedHost';
import { EditableAllowedItem } from './EditableAllowedItem';
import { EditAllowedHost } from './EditAllowedHost';
import { FieldArrayFor } from './FieldArrayFor';

const name = 'allowedHosts';

export type AllowedHostsCustomItemsProps = ComponentProps<'div'> & {
  form: FormStore<typeof PluginSettingsSchema>;
  onChangePartial?: (values: Partial<PluginSettingsSchemaInput>) => void;
};

export const AllowedHostsCustomItems: Component<
  AllowedHostsCustomItemsProps
> = (props) => {
  const others = omit(props, 'form', 'onChangePartial', 'class');

  // The list goes as it is: the core refuses a bad entry it adds and drops a bad saved one.
  const handleChange = () => {
    props.onChangePartial?.({
      [name]: getInput(props.form, { path: [name] }) as string[],
    });
  };

  const {
    editingIndex,
    setEditingIndex,
    startAdding,
    endAdding,
    isAdding,
    add,
    edit,
    remove,
  } = useCustomItemsEditing(() => props.form, name, handleChange);

  return (
    <div class={cn('gap-2 flex flex-col', props.class)} {...others}>
      <ul class='rounded-sm bg-inset flex flex-col'>
        <FieldArrayFor of={props.form} name={name}>
          {({ index }) => (
            <li>
              <Field of={props.form} path={[name, index()]}>
                {(field) => (
                  <EditableAllowedItem
                    {...getEditableAllowedItemArrayProps(
                      index,
                      setEditingIndex,
                      remove,
                      edit,
                    )}
                    item={AllowedHost}
                    editItem={EditAllowedHost}
                    name={String(index())}
                    value={field.input}
                    error={field.errors?.[0]}
                    editing={editingIndex() === index()}
                  />
                )}
              </Field>
            </li>
          )}
        </FieldArrayFor>
      </ul>

      <AddNewItem
        isAdding={isAdding()}
        onAddingStart={startAdding}
        onAdd={add}
        onCancel={endAdding}
      >
        {({ onAdd, onCancel }) => (
          <EditAllowedHost onSave={onAdd} onCancel={onCancel} />
        )}
      </AddNewItem>
    </div>
  );
};
