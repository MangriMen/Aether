import { createRoot, createSignal } from 'solid-js';

/** Counts the open dialogs that must not have a toast over them. */
const createToastCover = () => {
  // Dialogs open and close from effects, which Solid counts as writes from an owned scope.
  const [covering, setCovering] = createSignal(0, { ownedWrite: true });

  return {
    /**
     * Puts the toasts under the dialogs and out of reach of the pointer and the keyboard until the
     * returned function is called.
     */
    cover: () => {
      setCovering((count) => count + 1);

      return () => {
        setCovering((count) => count - 1);
      };
    },
    isCovered: () => covering() > 0,
  };
};

/** One for the app, as the list of toasts is. */
export const toastCover = createRoot(createToastCover);
