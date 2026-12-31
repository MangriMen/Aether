import type { JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

import type { AccessMark } from './unagreedAccess';

// Type aliases, not interfaces: only an alias is assignable to the `data-*` index signature of
// Solid 2's DOM attributes, which the item components' own props extend.
export type AllowedItemProps<T> = {
  value?: T;
  leadingItems?: JSX.Element;
  mark?: AccessMark | undefined;
};

export type EditAllowedItemProps<T> = Omit<
  AllowedItemProps<T>,
  'leadingItems' | 'mark'
> & {
  name?: string;
  onSave?: (value: T) => void;
  onCancel?: () => void;
};

export interface EditableAllowedItemProps<T> extends EditAllowedItemProps<T> {
  item: Component<AllowedItemProps<T>>;
  editItem: Component<EditAllowedItemProps<T>>;
  mark?: AccessMark | undefined;
  editable?: boolean;
  editing?: boolean;
  onEdit?: () => void;
  onRemove?: () => void;
}

export interface NewAllowedItemProps<T> {
  onAdd: (value: T) => void;
  onCancel: () => void;
}
