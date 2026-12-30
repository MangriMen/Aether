// The focus events of `focus()` are dispatched before it returns, so a flag is enough.
let returning = false;

/** Puts focus back where it was: not a move of the user's, so no tooltip opens for it. */
export const returnFocus = (element: HTMLElement) => {
  returning = true;
  element.focus();
  returning = false;
};

export const isReturningFocus = () => returning;
