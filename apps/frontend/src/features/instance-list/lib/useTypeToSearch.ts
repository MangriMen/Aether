import { onSettled } from 'solid-js';

/** Where a key is not for the search: a field that takes it, or a layer over the page. */
const TAKES_KEYS = 'input, textarea, select, [contenteditable="true"]';
const OVERLAY = '[role="dialog"], [role="menu"], [role="listbox"]';

/** Typing on the page goes to the search; Escape clears it. */
export const useTypeToSearch = (
  getPage: () => Element | undefined,
  getInput: () => HTMLInputElement | undefined,
  setQuery: (query: string) => void,
) => {
  onSettled(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const input = getInput();

      if (
        !input ||
        event.defaultPrevented ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        document.querySelector(OVERLAY)
      ) {
        return;
      }

      const target = event.target as Element;

      // The sidebar and the title bar are not the page: the sidebar may even cover it.
      if (target !== document.body && !getPage()?.contains(target)) {
        return;
      }

      if (event.key === 'Escape') {
        if (target === input || !target.closest(TAKES_KEYS)) {
          setQuery('');
        }

        return;
      }

      // A space presses the focused button. The focus moves before the character is typed,
      // so the field gets it.
      if (
        event.key.length === 1 &&
        event.key !== ' ' &&
        !target.closest(TAKES_KEYS)
      ) {
        input.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => window.removeEventListener('keydown', handleKeyDown);
  });
};
