import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { Field, getInput, type FormStore } from '@formisch/solid/v2';
import { For, omit, untrack } from 'solid-js';

import { cn } from '@/shared/utils';

import type {
  AllowedItemProps,
  EditAllowedItemProps,
} from '../model/allowedItem';
import type {
  AllowedPathValue,
  PluginSettingsSchema,
  PluginSettingsSchemaInput,
} from '../model/pluginSettingsSchema';
import type { AccessMark } from '../model/unagreedAccess';

import { useCustomItemsEditing } from '../lib/useCustomItemsEditing';
import { getEditableAllowedItemArrayProps } from '../model/getEditableAllowedItemArrayProps';
import { AddNewItem } from './AddNewItem';
import { EditableAllowedItem } from './EditableAllowedItem';
import { FieldArrayFor } from './FieldArrayFor';

export type AllowedCustomItemsProps<TValue extends string | AllowedPathValue> =
  ComponentProps<'div'> & {
    form: FormStore<typeof PluginSettingsSchema>;
    /** The list of the form to show; does not change while mounted. */
    name: keyof PluginSettingsSchemaInput;
    item: Component<AllowedItemProps<TValue>>;
    editItem: Component<EditAllowedItemProps<TValue>>;
    /** What a row shows and edits, from what the form holds for it. */
    toValue: (input: unknown) => TValue;
    markOf: (value: TValue) => AccessMark | undefined;
    /** Saved entries the form does not hold, as the plugin gets none of them. */
    unagreedItems: TValue[];
    onChangePartial?: (values: PluginSettingsSchemaInput) => void;
  };

/** The entries the user added to one list, each editable in place, and a row to add one. */
export const AllowedCustomItems = <TValue extends string | AllowedPathValue>(
  props: AllowedCustomItemsProps<TValue>,
) => {
  const others = omit(
    props,
    'form',
    'name',
    'item',
    'editItem',
    'toValue',
    'markOf',
    'unagreedItems',
    'onChangePartial',
    'class',
  );

  // The list goes as it is: the core refuses a bad entry it adds and drops a bad saved one.
  const handleChange = () => {
    props.onChangePartial?.({
      [props.name]: getInput(props.form, { path: [props.name] }),
    } as PluginSettingsSchemaInput);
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
  } = useCustomItemsEditing(
    () => props.form,
    untrack(() => props.name),
    handleChange,
  );

  return (
    <div class={cn('gap-2 flex flex-col', props.class)} {...others}>
      <ul class='rounded-sm bg-sunken flex flex-col'>
        <FieldArrayFor of={props.form} name={props.name}>
          {({ index }) => (
            <li>
              <Field of={props.form} path={[props.name, index()]}>
                {(field) => (
                  <EditableAllowedItem<TValue>
                    {...getEditableAllowedItemArrayProps<TValue>(
                      index,
                      setEditingIndex,
                      remove,
                      edit,
                    )}
                    item={props.item}
                    editItem={props.editItem}
                    name={String(index())}
                    value={props.toValue(field.input)}
                    mark={props.markOf(props.toValue(field.input))}
                    editing={editingIndex() === index()}
                  />
                )}
              </Field>
            </li>
          )}
        </FieldArrayFor>
        <For each={props.unagreedItems}>
          {(value) => (
            <li>
              <props.item value={value} mark='access' />
            </li>
          )}
        </For>
      </ul>

      <AddNewItem<TValue>
        isAdding={isAdding()}
        onAddingStart={startAdding}
        onAdd={add}
        onCancel={endAdding}
      >
        {({ onAdd, onCancel }) => (
          <props.editItem onSave={onAdd} onCancel={onCancel} />
        )}
      </AddNewItem>
    </div>
  );
};
