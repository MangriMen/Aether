import { createMemo, Show } from 'solid-js';

import type { EditableAllowedItemProps } from '../model/allowedItem';

import { AllowedItemActionButtons } from './AllowedItemActionButtons';

export const EditableAllowedItem = <T,>(props: EditableAllowedItemProps<T>) => {
  const leadingItems = createMemo(() =>
    (props.editable ?? true) ? (
      <AllowedItemActionButtons
        onEdit={props.onEdit}
        onRemove={props.onRemove}
      />
    ) : undefined,
  );

  return (
    <Show
      when={props.editing}
      fallback={
        <props.item
          leadingItems={leadingItems()}
          value={props.value}
          mark={props.mark}
        />
      }
    >
      <props.editItem
        name={props.name}
        onSave={props.onSave}
        onCancel={props.onCancel}
        value={props.value}
      />
    </Show>
  );
};
