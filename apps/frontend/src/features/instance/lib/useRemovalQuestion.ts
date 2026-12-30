import { createEffect, createSignal } from 'solid-js';

import { useAfterMenuClosed } from './useAfterMenuClosed';

/** The question before a removal; under a dropdown it waits for the menu to go. */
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

  const later = useAfterMenuClosed();

  // The instance that was asked about is gone, and the menu is now another one's.
  createEffect(getInstanceId, (id, previous) => {
    if (previous !== undefined && id !== previous) {
      later.cancel();
      setOpen(false);
    }
  });

  return {
    isOpen,
    setOpen,
    ask: () => {
      if (isDropdown()) {
        later.defer(() => setOpen(true));
        // Told at once: the instance asked about is not to change in between.
        onOpenChange(true);
      } else {
        setOpen(true);
      }
    },
    onMenuClosed: later.onMenuClosed,
  };
};
