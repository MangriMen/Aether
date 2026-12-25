import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { Field, getErrors, getInput, type FormStore } from '@formisch/solid/v2';
import { omit } from 'solid-js';

import { cn } from '@/shared/utils';

import type {
  PluginSettingsSchema,
  AllowedPathErrors,
  AllowedPathValue,
  PluginSettingsSchemaInput,
} from '../model/pluginSettingsSchema';

import { useCustomItemsEditing } from '../lib/useCustomItemsEditing';
import { getEditableAllowedItemArrayProps } from '../model/getEditableAllowedItemArrayProps';
import { AddNewItem } from './AddNewItem';
import { AllowedPath } from './AllowedPath';
import { EditableAllowedItem } from './EditableAllowedItem';
import { EditAllowedPath } from './EditAllowedPath';
import { FieldArrayFor } from './FieldArrayFor';

const name = 'allowedPaths';

export type AllowedPathsCustomItemsProps = ComponentProps<'div'> & {
  form: FormStore<typeof PluginSettingsSchema>;
  onChangePartial?: (values: Partial<PluginSettingsSchemaInput>) => void;
};

export const AllowedPathsCustomItems: Component<
  AllowedPathsCustomItemsProps
> = (props) => {
  const others = omit(props, 'form', 'onChangePartial', 'class');

  // The list goes as it is: the core refuses a bad folder it adds and drops a bad saved one.
  const handleChange = () => {
    props.onChangePartial?.({
      [name]: getInput(props.form, { path: [name] }) as AllowedPathValue[],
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
                  <Field of={props.form} path={[name, index(), 'hostPath']}>
                    {(hostField) => (
                      <EditableAllowedItem<AllowedPathValue, AllowedPathErrors>
                        {...getEditableAllowedItemArrayProps(
                          index,
                          setEditingIndex,
                          remove,
                          edit,
                        )}
                        item={AllowedPath}
                        editItem={EditAllowedPath}
                        name={String(index())}
                        value={{
                          hostPath: field.input?.hostPath ?? '',
                          pluginPath: field.input?.pluginPath ?? '',
                          readOnly: field.input?.readOnly ?? true,
                          ignoredReason: field.input?.ignoredReason,
                        }}
                        error={{
                          hostPath: hostField.errors?.[0],
                          pluginPath: getErrors(props.form, {
                            path: [name, index(), 'pluginPath'],
                          })?.[0],
                        }}
                        editing={editingIndex() === index()}
                      />
                    )}
                  </Field>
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
          <EditAllowedPath onSave={onAdd} onCancel={onCancel} />
        )}
      </AddNewItem>
    </div>
  );
};
