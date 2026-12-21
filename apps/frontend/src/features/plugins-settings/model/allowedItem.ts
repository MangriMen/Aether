import type { JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

// Type aliases, not interfaces: only an alias is assignable to the `data-*` index signature of
// Solid 2's DOM attributes, which the item components' own props extend.
export type AllowedItemProps<T, E> = {
  value?: T;
  error?: E;
  leadingItems?: JSX.Element;
};

export type EditAllowedItemProps<T, E> = Omit<
  AllowedItemProps<T, E>,
  'leadingItems'
> & {
  name?: string;
  onSave?: (value: T) => void;
  onCancel?: () => void;
};

export interface EditableAllowedItemProps<T, E> extends EditAllowedItemProps<
  T,
  E
> {
  item: Component<AllowedItemProps<T, E>>;
  editItem: Component<EditAllowedItemProps<T, E>>;
  editable?: boolean;
  editing?: boolean;
  onEdit?: () => void;
  onRemove?: () => void;
}

export interface NewAllowedItemProps<T> {
  onAdd: (value: T) => void;
  onCancel: () => void;
}
