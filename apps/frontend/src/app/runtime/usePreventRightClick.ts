import { createEffect } from 'solid-js';

import { createPreventRightClick } from './createPreventRightClick';

const ALLOWED_CONTEXT_MENU_TAGS = new Set(['INPUT', 'SELECT', 'TEXTAREA']);

/**
 * Hook to prevent right click context menu
 *
 * @remarks
 * This hook listens to the contextmenu event on document.body and prevents
 * the default context menu from showing if the event target is not an input
 * field or a select element.
 */
export const usePreventRightClick = () => {
  const preventRightClick = createPreventRightClick(ALLOWED_CONTEXT_MENU_TAGS);

  createEffect(
    () => undefined,
    () => {
      document.body.addEventListener('contextmenu', preventRightClick);

      return () =>
        document.body.removeEventListener('contextmenu', preventRightClick);
    },
  );
};
