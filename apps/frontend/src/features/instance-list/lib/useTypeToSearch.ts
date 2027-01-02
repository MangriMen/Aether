import { onSettled } from 'solid-js';

/** Where a key is not for the search: a field that takes it, or a layer over the page. */
const TAKES_KEYS =
  'input:not([type="checkbox"]), textarea, select, [contenteditable="true"]';
const OVERLAY = '[role="dialog"], [role="menu"], [role="listbox"]';

export const takesKeys = (target: Element) => !!target.closest(TAKES_KEYS);

export const isOverlayOpen = () => !!document.querySelector(OVERLAY);

/** The sidebar and the title bar are not the page: the sidebar may even cover it. */
export const isPageTarget = (target: Element, page: Element | undefined) =>
  target === document.body || !!page?.contains(target);

/** Typing on the page goes to the search; Escape clears it. */
export const useTypeToSearch = (
  getPage: () => Element | undefined,
  getInput: () => HTMLInputElement | undefined,
  setQuery: (query: string) => void,
  /** Takes an Escape out of the field before the search does: `true` when it had a use for it. */
  takeEscape?: () => boolean,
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
        isOverlayOpen()
      ) {
        return;
      }

      const target = event.target as Element;

      if (!isPageTarget(target, getPage())) {
        return;
      }

      if (event.key === 'Escape') {
        if (target === input || (!takesKeys(target) && !takeEscape?.())) {
          setQuery('');
        }

        return;
      }

      // A space presses the focused button. The focus moves before the character is typed,
      // so the field gets it.
      if (event.key.length === 1 && event.key !== ' ' && !takesKeys(target)) {
        input.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => window.removeEventListener('keydown', handleKeyDown);
  });
};
