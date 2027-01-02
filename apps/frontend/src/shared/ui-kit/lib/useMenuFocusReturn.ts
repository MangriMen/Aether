import { returnFocus } from './focusReturn';

/**
 * For a menu that is not modal: it leaves the focus nowhere as it goes, and tells nobody.
 * `setTrigger` is the ref of the button of the menu. `fromTrigger` is for what closes the menu
 * from within, Escape or an item: a click outside keeps the focus where it went.
 */
export const useMenuFocusReturn = () => {
  let trigger: HTMLElement | undefined;

  return {
    setTrigger: (element: HTMLElement) => {
      trigger = element;
    },
    /**
     * Gives the button the focus and then runs `action`: a dialog that opens gives it back
     * there. Later, as an open menu takes the focus back.
     */
    fromTrigger: (action?: () => void) => () => {
      setTimeout(() => {
        if (trigger) {
          returnFocus(trigger);
        }

        action?.();
      });
    },
  };
};
