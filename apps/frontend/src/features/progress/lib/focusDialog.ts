/**
 * For a control that is about to go away with what it did: the focus stays in the list or the
 * window it is in, and does not drop to the page under them.
 */
export const focusDialog = (control: HTMLElement) => {
  control.closest<HTMLElement>('[role="dialog"]')?.focus();
};
