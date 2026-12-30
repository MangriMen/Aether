import { createSignal, type Accessor } from 'solid-js';

import { showDialog } from '@/shared/dialogs';
import { hasOpenDialog } from '@/shared/ui-kit';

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
      // Over a dialog, the tasks window among them, the list would take its Escape.
      if (hasOpenDialog()) {
        return;
      }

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
    // The list itself takes the focus: its first button clears or calls off, which a second
    // Enter on the indicator must not do.
    onOpenAutoFocus: (event: Event) => {
      event.preventDefault();

      if (!isOpenedByWork) {
        (event.target as HTMLElement).focus();
      }
    },
    // A list that opened by itself closes without taking the focus from where the user is.
    onCloseAutoFocus: (event: Event) => {
      const focused = document.activeElement;

      if (
        focused &&
        focused !== document.body &&
        !(event.target as HTMLElement).contains(focused)
      ) {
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
