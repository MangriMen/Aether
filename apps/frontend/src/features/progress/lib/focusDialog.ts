/**
 * For a control that is about to go away with what it did: the focus stays in the list or the
 * window it is in, as long as something is left to show there.
 */
export const focusDialog = (control: HTMLElement) => {
  control.closest<HTMLElement>('[role="dialog"]')?.focus();
};
