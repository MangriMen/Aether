/**
 * What stays in place while the pointer or the focus is on the toasts: the ones it found in
 * sight (`kept`), and `since`, the newest id of that moment.
 */
export interface ToastHold {
  since: number;
  kept: number[];
}

interface StackedToast {
  id: number;
  /** An error or a warning. */
  urgent: boolean;
}

/**
 * The toasts that are folded away under "N more": all but the `limit` newest. Ids grow with
 * each new toast, so what is new is seen even over messages that stay until closed.
 *
 * A held toast is never folded away. Others fill the room that is left, and the newest error
 * or warning that came during the hold is in sight even with no room for it.
 */
export const getFoldedToastIds = (
  toasts: StackedToast[],
  limit: number,
  hold?: ToastHold | null,
): number[] => {
  const sorted = [...toasts].sort((a, b) => a.id - b.id);
  const loose = sorted.filter((toast) => !hold?.kept.includes(toast.id));
  const room = Math.max(0, limit - (sorted.length - loose.length));
  const folded = loose.slice(0, Math.max(0, loose.length - room));
  const unseen = hold
    ? sorted.filter((toast) => toast.urgent && toast.id > hold.since).at(-1)
    : undefined;

  return folded.filter((toast) => toast !== unseen).map((toast) => toast.id);
};

/**
 * The place of a toast among the others. The list is pinned to the bottom, so what comes during
 * a hold goes above everything, the newest first: nothing under the pointer moves.
 */
export const getToastOrder = (
  id: number,
  hold: ToastHold | null,
): number | undefined => (hold && id > hold.since ? -id : undefined);

/** How many toasts are in sight at once. */
export const getToastLimit = (isLowWindow: boolean): number =>
  isLowWindow ? 1 : 2;
