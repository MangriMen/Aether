import { onCleanup } from 'solid-js';

/**
 * For what has to wait until a dropdown has gone. A dropdown gives the focus to its button as it
 * goes, and would take it from a dialog that is already open; and its items are on screen until
 * then, and would be seen to change.
 */
export const useAfterMenuClosed = () => {
  let pending: (() => void) | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const cancel = () => {
    clearTimeout(timer);
    pending = undefined;
  };

  onCleanup(cancel);

  return {
    defer: (action: () => void) => {
      pending = action;
    },
    cancel,
    onMenuClosed: () => {
      const action = pending;
      pending = undefined;

      if (action) {
        // After the button has the focus: the dialog gives it back there.
        timer = setTimeout(action);
      }
    },
  };
};
