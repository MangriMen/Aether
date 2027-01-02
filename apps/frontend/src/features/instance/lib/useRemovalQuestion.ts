import { createEffect, createSignal, untrack } from 'solid-js';

import { useAfterMenuClosed } from '@/shared/ui-kit';

/** The question before a removal; it waits for the menu to go. */
export const useRemovalQuestion = (
  getInstanceId: () => string,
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
      // The handler of the caller may be made for the instance it shows now.
      untrack(() => setOpen(false));
    }
  });

  return {
    isOpen,
    setOpen,
    ask: () => {
      later.defer(() => setOpen(true));
      // Told at once: the instance asked about is not to change in between.
      onOpenChange(true);
    },
    onMenuClosed: later.onMenuClosed,
  };
};
