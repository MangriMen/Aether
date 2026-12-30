import { createSignal, type Accessor } from 'solid-js';

import { showDialog } from '@/shared/dialogs';

import type { ProgressIndex } from '../model/progressTree';

import { ProgressDetailsDialog } from '../ui/ProgressDetailsDialog';
import { useProgressMenuShowActions } from './useProgressMenuShowActions';

/** The short list: it opens by itself for new work, and by the button. */
export const useTasksPopover = (index: Accessor<ProgressIndex>) => {
  const [isOpen, setIsOpen] = createSignal(false);
  // Opened by itself, it must not take the focus from what the user is doing.
  let isOpenedByWork = false;

  useProgressMenuShowActions(
    index,
    () => setIsOpen(false),
    () => {
      isOpenedByWork = true;
      setIsOpen(true);
    },
  );

  return {
    isOpen,
    setOpen: (open: boolean) => {
      isOpenedByWork = false;
      setIsOpen(open);
    },
    onOpenAutoFocus: (event: Event) => {
      if (isOpenedByWork) {
        event.preventDefault();
      }
    },
    showDetails: () => {
      setIsOpen(false);
      // The window gives the focus back to where it was when it opened.
      document.querySelector<HTMLElement>('[data-task-indicator]')?.focus();
      showDialog('progress', ProgressDetailsDialog);
    },
  };
};
