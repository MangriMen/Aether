/**
 * Puts the focus of an opening dialog on its refusal, not on the scrolling part that comes
 * before it.
 */
export const useCancelFocus = () => {
  let cancelButton: HTMLButtonElement | undefined;

  return {
    cancelRef: (button: HTMLButtonElement) => {
      cancelButton = button;
    },
    onOpenAutoFocus: (event: Event) => {
      event.preventDefault();
      cancelButton?.focus();
    },
  };
};
