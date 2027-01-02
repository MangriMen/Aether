import { onSettled } from 'solid-js';

import type { InstanceSelection } from './useInstanceSelection';

import { CARD_SLOT_ATTRIBUTE } from './useCardFlip';
import { isOverlayOpen, isPageTarget, takesKeys } from './useTypeToSearch';

/**
 * Ctrl+A selects what "Select all" does. While something is selected the cards have no context
 * menu: "Remove" in it would remove one instance and not the selected ones.
 */
export const useSelectionKeys = (
  getPage: () => Element | undefined,
  selection: InstanceSelection,
) => {
  onSettled(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as Element;

      if (
        // By the code: the letter is another one in another layout.
        event.code !== 'KeyA' ||
        !(event.ctrlKey || event.metaKey) ||
        event.altKey ||
        event.shiftKey ||
        event.defaultPrevented ||
        !selection.isEnabled() ||
        isOverlayOpen() ||
        !isPageTarget(target, getPage()) ||
        takesKeys(target)
      ) {
        return;
      }

      // Or the text of the page is selected.
      event.preventDefault();
      selection.selectAll();
    };

    const handleContextMenu = (event: MouseEvent) => {
      const target = event.target as Element;

      if (
        selection.isMode() &&
        getPage()?.contains(target) &&
        target.closest(`[${CARD_SLOT_ATTRIBUTE}]`)
      ) {
        event.preventDefault();
        // Before the menu of the card hears of it.
        event.stopPropagation();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('contextmenu', handleContextMenu, true);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('contextmenu', handleContextMenu, true);
    };
  });
};
