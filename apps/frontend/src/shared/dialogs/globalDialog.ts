import type { DialogRootProps } from '@kobalte/core/dialog';
import type { Component, StoreReturn } from 'solid-js';

import { createStore } from 'solid-js';

export type DialogComponentProps = DialogRootProps;

type NonNullableDialogItem<
  T extends DialogComponentProps = DialogComponentProps,
> = {
  dialog: Component<T>;
  props: DialogComponentProps | null;
  open: boolean;
  preventRemove: boolean;
};

type GlobalDialogType<T extends DialogComponentProps = DialogComponentProps> = {
  dialogs: Record<string, NonNullableDialogItem<T>>;
};

// Timers that remove closed dialogs. Nothing draws them, so they live outside the store,
// where a show right after a close (in the same tick) sees the timer it has to stop.
const removalTimers = new Map<string, number>();

const cancelRemoval = (id: string) => {
  clearTimeout(removalTimers.get(id));
  removalTimers.delete(id);
};

let globalDialogStore: StoreReturn<GlobalDialogType> | undefined;

const getOrCreateDialogStore = () => {
  if (!globalDialogStore) {
    // The store is a module singleton kept whole as a tuple, not read here.
    // eslint-disable-next-line solid/reactivity
    globalDialogStore = createStore<GlobalDialogType>(
      { dialogs: {} },
      { name: 'globalDialog' },
    );
  }

  return globalDialogStore;
};

// A dialog with required props of its own cannot be shown without them.
type ShowDialogArgs<T> =
  Partial<T> extends T
    ? [props?: T | null, preventRemove?: boolean]
    : [props: T, preventRemove?: boolean];

export const showDialog = <T extends DialogComponentProps>(
  id: string,
  dialog: Component<T>,
  ...[props = null, preventRemove = false]: ShowDialogArgs<NoInfer<T>>
) => {
  const [, setStore] = getOrCreateDialogStore();

  cancelRemoval(id);

  setStore((store) => {
    const entry: NonNullableDialogItem = {
      dialog: dialog as Component<DialogComponentProps>,
      props,
      open: true,
      preventRemove,
    };
    const current = store.dialogs[id];

    // A kept entry is written into, never replaced; its props are not merged with the new ones.
    if (current) {
      Object.assign(current, entry);
    } else {
      store.dialogs[id] = entry;
    }
  });
};

export const closeDialog = (
  id: string,
  preventRemove: boolean = false,
  timeout: number = 200,
) => {
  const [, setStore] = getOrCreateDialogStore();
  let closed = false;

  // Decided on the draft: the store itself reads as it was before a show made in the same tick.
  setStore((store) => {
    const dialog = store.dialogs[id];

    // Not shown, or already closing.
    if (!dialog?.open) {
      return;
    }

    dialog.open = false;
    closed = true;
  });

  if (!closed || preventRemove) {
    return;
  }

  cancelRemoval(id);
  removalTimers.set(
    id,
    window.setTimeout(() => {
      removalTimers.delete(id);
      setStore((store) => {
        delete store.dialogs[id];
      });
    }, timeout),
  );
};

/** Closes a dialog as Escape would: its owner is told first. */
export const dismissDialog = (id: string) => {
  const [store] = getOrCreateDialogStore();
  const dialog = store.dialogs[id];

  dialog?.props?.onOpenChange?.(false);
  closeDialog(id, dialog?.preventRemove);
};

export const dismissDialogsExcept = (keptIds: readonly string[]) => {
  const [store] = getOrCreateDialogStore();

  for (const [id, dialog] of Object.entries(store.dialogs)) {
    if (dialog.open && !keptIds.includes(id)) {
      dismissDialog(id);
    }
  }
};

export const useGlobalDialog = () => {
  return getOrCreateDialogStore();
};
