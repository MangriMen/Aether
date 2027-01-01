import { onCleanup } from 'solid-js';

/**
 * For what has to wait until a menu has gone. A menu, a context one too, gives the focus to its
 * trigger as it goes, and would take it from a dialog that is already open; and the items of a
 * dropdown are on screen until then, and would be seen to change. `onMenuClosed` is the
 * `onCloseAutoFocus` of the content of the menu.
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
        // After the trigger has the focus: the dialog gives it back there.
        timer = setTimeout(action);
      }
    },
  };
};
