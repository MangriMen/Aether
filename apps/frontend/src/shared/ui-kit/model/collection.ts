import type {
  SelectListboxOptions,
  SelectRootItemComponentProps,
} from '@kobalte/core/select';

// Kobalte 2 declares its collection types only in the root entry, which its exports map does not expose.

/** A node of a Kobalte list collection: an option or a section. */
export type CollectionNode<T> = SelectRootItemComponentProps<T>['item'];

/** The collection accessor a Kobalte listbox hands its render function. */
export type CollectionAccessor<T> = Parameters<
  Extract<SelectListboxOptions<T>['children'], (...args: never[]) => unknown>
>[0];
