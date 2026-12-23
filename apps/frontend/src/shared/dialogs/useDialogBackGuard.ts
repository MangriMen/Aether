import { useBeforeLeave } from '@solidjs/router';
import { onSettled } from 'solid-js';

import { dismissTopDialog } from '@/shared/ui-kit';

import { dismissDialogsExcept } from './globalDialog';
import { takeUrlDialogStepBack, URL_DIALOG_IDS } from './urlDialog';

const MOUSE_BACK_BUTTON = 3;

// With no entry behind, a back input raises no navigation to stop.
const dismissWhereNothingIsBehind = (event: Event) => {
  if (window.navigation?.canGoBack === false && dismissTopDialog()) {
    event.preventDefault();
  }
};

/**
 * Makes Back close the topmost dialog instead of leaving the page, and closes the dialogs without a
 * URL when the page under them changes. Call once, under the router.
 */
export const useDialogBackGuard = () => {
  useBeforeLeave((event) => {
    if (typeof event.to === 'number') {
      if (takeUrlDialogStepBack()) {
        return;
      }

      // A dialog the URL drives is on top: the step itself closes it.
      if (event.to < 0 && dismissTopDialog()) {
        event.preventDefault();
        return;
      }

      if (event.to < 0) {
        return;
      }
    } else if (
      new URL(event.to, window.location.origin).pathname === event.from.pathname
    ) {
      return;
    }

    dismissDialogsExcept(Object.values(URL_DIALOG_IDS));
  });

  onSettled(() => {
    const handleMouseUp = (event: MouseEvent) => {
      if (event.button === MOUSE_BACK_BUTTON) {
        dismissWhereNothingIsBehind(event);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.altKey && event.key === 'ArrowLeft') {
        dismissWhereNothingIsBehind(event);
      }
    };

    window.addEventListener('mouseup', handleMouseUp, true);
    window.addEventListener('keydown', handleKeyDown, true);

    return () => {
      window.removeEventListener('mouseup', handleMouseUp, true);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  });
};
