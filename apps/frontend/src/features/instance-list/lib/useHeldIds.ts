import { createSignal } from 'solid-js';

/**
 * The instance whose menu or question of a removal is open. Apart, as the menu closes after it
 * has opened the dialog.
 */
export const useHeldIds = () => {
  const [menuId, setMenuId] = createSignal<string>();
  const [dialogId, setDialogId] = createSignal<string>();

  const hold = (setHeld: typeof setMenuId, id: string) => (isOpen: boolean) => {
    setHeld((held) => {
      if (isOpen) {
        return id;
      }

      return held === id ? undefined : held;
    });
  };

  return {
    menuId,
    dialogId,
    isHeld: (id: string) => id === menuId() || id === dialogId(),
    holdMenu: (id: string) => hold(setMenuId, id),
    holdDialog: (id: string) => hold(setDialogId, id),
  };
};
