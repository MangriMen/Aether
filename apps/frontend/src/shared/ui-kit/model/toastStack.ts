/**
 * The toasts that are folded away under "N more": all but the `limit` newest. Ids grow with
 * each new toast, so what is new is seen even over messages that stay until closed.
 */
export const getFoldedToastIds = (ids: number[], limit: number): number[] =>
  [...ids].sort((a, b) => a - b).slice(0, Math.max(0, ids.length - limit));

/** How many toasts are in sight at once. */
export const getToastLimit = (isLowWindow: boolean): number =>
  isLowWindow ? 1 : 2;
