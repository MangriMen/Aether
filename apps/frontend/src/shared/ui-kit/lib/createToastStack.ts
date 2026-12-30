import { createSignal } from 'solid-js';

import { getFoldedToastIds } from '../model/toastStack';

export interface ToastEntry {
  id: number;
  /** Takes the toast down the way its close button does, with the exit animation. */
  close: () => void;
  /** Tells the owner of the toast that the user closed it. */
  dismiss: () => void;
}

/** The mounted toasts, and which of them are folded away. */
export const createToastStack = () => {
  // Entries come and go with the toasts, which Solid counts as writes from an owned scope.
  const [entries, setEntries] = createSignal<ToastEntry[]>([], {
    ownedWrite: true,
  });
  const [limit, setLimit] = createSignal(2, { ownedWrite: true });
  const [expanded, setExpanded] = createSignal(false, { ownedWrite: true });

  const overflows = () => entries().length > limit();

  const foldedIds = () =>
    expanded()
      ? []
      : getFoldedToastIds(
          entries().map((entry) => entry.id),
          limit(),
        );

  return {
    entries,
    foldedIds,
    overflows,
    setLimit,
    expand: () => setExpanded(true),
    collapse: () => setExpanded(false),
    add: (entry: ToastEntry) => setEntries((list) => [...list, entry]),
    // By the entry, not the id: an updated toast mounts anew under the same id.
    remove: (entry: ToastEntry) =>
      setEntries((list) => list.filter((other) => other !== entry)),
  };
};

export type ToastStack = ReturnType<typeof createToastStack>;
