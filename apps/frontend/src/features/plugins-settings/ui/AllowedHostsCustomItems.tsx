import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { Field, validate, type FormStore } from '@formisch/solid/v2';
import { omit } from 'solid-js';

import { cn } from '@/shared/utils';

import type {
  PluginSettingsSchema,
  PluginSettingsSchemaOutput,
} from '../model/pluginSettingsValidation';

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
  onChangePartial?: (values: Partial<PluginSettingsSchemaOutput>) => void;
};

export const AllowedHostsCustomItems: Component<
  AllowedHostsCustomItemsProps
> = (props) => {
  const others = omit(props, 'form', 'onChangePartial', 'class');

  const handleChange = async () => {
    const result = await validate(props.form);

    if (!result.success) {
      return;
    }

    props.onChangePartial?.({
      [name]: result.output[name],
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
      <ul class='rounded-sm bg-black/20 flex flex-col'>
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
