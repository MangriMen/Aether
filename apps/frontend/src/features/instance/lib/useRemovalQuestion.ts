import { createEffect, createSignal, onCleanup } from 'solid-js';

/**
 * The question before a removal. A dropdown gives the focus to its button as it goes, and would
 * take it from a question that is already open: under one the question waits for it.
 */
export const useRemovalQuestion = (
  getInstanceId: () => string,
  isDropdown: () => boolean | undefined,
  onOpenChange: (isOpen: boolean) => void,
) => {
  const [isOpen, setIsOpen] = createSignal(false);

  const setOpen = (value: boolean) => {
    setIsOpen(value);
    onOpenChange(value);
  };

  let isAsked = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  onCleanup(() => clearTimeout(timer));

  // The instance that was asked about is gone, and the menu is now another one's.
  createEffect(getInstanceId, (id, previous) => {
    if (previous !== undefined && id !== previous) {
      clearTimeout(timer);
      isAsked = false;
      setOpen(false);
    }
  });

  return {
    isOpen,
    setOpen,
    ask: () => {
      if (isDropdown()) {
        isAsked = true;
        // Told at once: the instance asked about is not to change in between.
        onOpenChange(true);
      } else {
        setOpen(true);
      }
    },
    onMenuClosed: () => {
      if (isAsked) {
        isAsked = false;
        // After the button has the focus: the dialog gives it back there.
        timer = setTimeout(() => setOpen(true));
      }
    },
  };
};
