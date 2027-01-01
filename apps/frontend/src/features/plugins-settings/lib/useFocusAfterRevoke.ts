import { createEffect, onCleanup } from 'solid-js';

const REVOKE_BUTTONS = 'button[data-revoke]';

/**
 * Where the focus goes when a grant is taken back. Its button is disabled by the save and then
 * gone, and the dialog around would move the focus to its first tab.
 */
export const useFocusAfterRevoke = (
  isSaving: () => boolean | undefined,
  /** For when the section goes with its last row. */
  fallback: () => HTMLElement | undefined,
) => {
  let section: HTMLElement | undefined;
  let revoked = 0;

  createEffect(isSaving, (saving, wasSaving) => {
    // Still on the section: the user has not moved the focus during the save.
    if (!wasSaving || saving || document.activeElement !== section) {
      return;
    }

    const buttons = section!.querySelectorAll<HTMLElement>(REVOKE_BUTTONS);
    // The row that took the place of the revoked one, or the one above the last.
    (buttons[revoked] ?? buttons[buttons.length - 1])?.focus();
  });

  onCleanup(() => {
    if (section && document.activeElement === section) {
      // After the section has left the page, before the dialog sees the focus lost.
      queueMicrotask(() => fallback()?.focus());
    }
  });

  return {
    setSection: (element: HTMLElement) => {
      section = element;
    },
    /** Holds the focus in the section, before the press disables the buttons. */
    holdFocus: (pressed: Element) => {
      revoked = [...section!.querySelectorAll(REVOKE_BUTTONS)].indexOf(pressed);
      section!.focus();
    },
  };
};
