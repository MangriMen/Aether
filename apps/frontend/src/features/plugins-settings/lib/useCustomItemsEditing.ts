import type { Accessor } from 'solid-js';

import { insert, remove, replace, type FormStore } from '@formisch/solid/v2';
import { createMemo, createSignal } from 'solid-js';

import type {
  AllowedPathValue,
  PluginSettingsSchema,
  PluginSettingsSchemaInput,
} from '../model/pluginSettingsSchema';

export const useCustomItemsEditing = (
  form: Accessor<FormStore<typeof PluginSettingsSchema>>,
  name: keyof PluginSettingsSchemaInput,
  onChange?: () => void,
) => {
  const [editingIndex, setEditingIndex] = createSignal<number | null>(null);

  const startAdding = () => setEditingIndex(-1);
  const endAdding = () => setEditingIndex(null);

  const isAdding = createMemo(() => editingIndex() === -1);

  const handleAdd = (value: string | AllowedPathValue) => {
    endAdding();
    insert(form(), { path: [name], initialInput: value });
    onChange?.();
  };

  const handleEdit = (index: number, value: string | AllowedPathValue) => {
    replace(form(), { path: [name], at: index, initialInput: value });
    setEditingIndex(null);
    onChange?.();
  };

  const handleRemove = (index: number) => {
    // A row editor holds its place by index, which now means another entry.
    setEditingIndex((open) => (open === -1 ? open : null));
    remove(form(), { path: [name], at: index });
    onChange?.();
  };

  return {
    editingIndex,
    setEditingIndex,
    startAdding,
    endAdding,
    isAdding,
    add: handleAdd,
    edit: handleEdit,
    remove: handleRemove,
  };
};
