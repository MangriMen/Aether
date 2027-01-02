import type { SelectableInstance } from '../model/selection';

import {
  getPressedState,
  SELECT_PLACE_ATTRIBUTE,
  useCardSelection,
} from '../model/selectionContext';

/** What the button of a card takes to be a part of the selection. */
export const useCardSelectionProps = (
  instance: () => SelectableInstance,
  place: () => string,
  /** What a press does when the selection has no use for it. */
  open: () => void,
) => {
  const selection = useCardSelection();

  return {
    // No context menu while something is selected, by a right click or a long press:
    // "Remove" in it would remove one instance and not the selected ones.
    get disabled() {
      return selection.isMode();
    },
    // Nor the menu of the webview, which the app lets through on what has one of its own.
    get 'data-context-menu-safe'() {
      return selection.isMode() ? 'false' : 'true';
    },
    get [SELECT_PLACE_ATTRIBUTE]() {
      return place();
    },
    get 'aria-pressed'() {
      return getPressedState(selection, instance());
    },
    get isSelected() {
      return selection.isSelected(instance());
    },
    onClick: (event: MouseEvent) => {
      if (!selection.press(instance(), place(), event)) {
        open();
      }
    },
    onKeyDown: (event: KeyboardEvent) =>
      selection.keyDown(event, instance(), place()),
  };
};
