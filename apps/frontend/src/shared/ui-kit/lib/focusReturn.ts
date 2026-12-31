// The focus events of `focus()` are dispatched before it returns, so a flag is enough.
let returning = false;

/** The newest toast in sight: not folded away and not on its way out. */
export const findNewestToast = (list: ParentNode): HTMLElement | undefined =>
  [
    ...list.querySelectorAll<HTMLElement>(
      '[data-toast-id]:not([hidden], [data-closed])',
    ),
  ].at(-1);

/**
 * Puts focus back where it was: not a move of the user's, so no tooltip opens for it. A toast
 * that was folded away meanwhile cannot take it: the one now in sight does.
 */
export const returnFocus = (element: HTMLElement) => {
  const isFolded = element.closest('[data-toast-id][hidden]') !== null;

  returning = true;
  (isFolded ? findNewestToast(document) : element)?.focus();
  returning = false;
};

export const isReturningFocus = () => returning;
