import { createSignal, untrack } from 'solid-js';

import {
  getFoldedToastIds,
  getToastOrder,
  type ToastHold,
} from '../model/toastStack';

export interface ToastEntry {
  id: number;
  /** An error or a warning. */
  urgent: boolean;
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
  const [hold, setHold] = createSignal<ToastHold | null>(null, {
    ownedWrite: true,
  });

  const overflows = () => entries().length > limit();

  const foldedIds = () =>
    expanded() ? [] : getFoldedToastIds(entries(), limit(), hold());

  /**
   * A hold of what is in sight in the usual view, expanded or not. A picture of this moment,
   * untracked also when taken from an effect.
   */
  const takeHold = (isExpanded: boolean): ToastHold =>
    untrack(() => {
      const ids = entries().map((entry) => entry.id);
      const folded = isExpanded ? [] : getFoldedToastIds(entries(), limit());

      return {
        since: Math.max(-1, ...ids),
        kept: ids.filter((id) => !folded.includes(id)),
      };
    });

  // Asked for by the user, so a held view starts over from the usual one.
  const show = (isExpanded: boolean) => {
    setExpanded(isExpanded);
    setHold((current) => current && takeHold(isExpanded));
  };

  return {
    entries,
    foldedIds,
    overflows,
    expanded,
    setLimit,
    expand: () => show(true),
    collapse: () => show(false),
    hold: () => setHold((current) => current ?? takeHold(expanded())),
    /** Adds to the held ones a toast that came later and is pointed at now. */
    keep: (id: number) =>
      setHold((current) =>
        current && !current.kept.includes(id)
          ? { since: current.since, kept: [...current.kept, id] }
          : current,
      ),
    release: () => setHold(null),
    isHeld: () => hold() !== null,
    orderOf: (id: number) => getToastOrder(id, hold()),
    add: (entry: ToastEntry) => setEntries((list) => [...list, entry]),
    // By the entry, not the id: an updated toast mounts anew under the same id.
    remove: (entry: ToastEntry) =>
      setEntries((list) => list.filter((other) => other !== entry)),
  };
};

export type ToastStack = ReturnType<typeof createToastStack>;
