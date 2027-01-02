import { onSettled } from 'solid-js';

import type { InstanceSelection } from './useInstanceSelection';

import { isOverlayOpen, isPageTarget, takesKeys } from './useTypeToSearch';

/** Ctrl+A selects what "Select all" does. */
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

    window.addEventListener('keydown', handleKeyDown);

    return () => window.removeEventListener('keydown', handleKeyDown);
  });
};
