import { onSettled } from 'solid-js';

import type { InstanceSelection } from './useInstanceSelection';

import { isOverlayOpen, isPageTarget, takesKeys } from './useTypeToSearch';

/** Ctrl+A selects what "Select all" does, Delete asks to remove the selected ones. */
export const useSelectionKeys = (
  getPage: () => Element | undefined,
  selection: InstanceSelection,
  askToRemove: () => void,
) => {
  onSettled(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as Element;
      // By the code: the letter is another one in another layout.
      const isSelectAll =
        event.code === 'KeyA' && (event.ctrlKey || event.metaKey);
      const isRemove =
        event.key === 'Delete' &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.repeat &&
        selection.isMode();

      if (
        !(isSelectAll || isRemove) ||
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

      if (isRemove) {
        askToRemove();
      } else {
        selection.selectAll();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => window.removeEventListener('keydown', handleKeyDown);
  });
};
