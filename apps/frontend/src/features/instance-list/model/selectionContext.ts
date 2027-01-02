import { createContext, useContext } from 'solid-js';

import type { InstanceSelection } from '../lib/useInstanceSelection';
import type { SelectableInstance } from './selection';

/** What a card asks of the selection. */
export type CardSelection = Pick<
  InstanceSelection,
  | 'isEnabled'
  | 'isMode'
  | 'isSelected'
  | 'isOnScreen'
  | 'toggle'
  | 'press'
  | 'keyDown'
>;

const no = () => false;

// Off by default: a card outside of the list is only a card.
export const InstanceSelectionContext = createContext<CardSelection>({
  isEnabled: no,
  isMode: no,
  isSelected: no,
  isOnScreen: no,
  toggle: () => {},
  press: no,
  keyDown: () => {},
});

export const useCardSelection = () => useContext(InstanceSelectionContext);

/** `aria-pressed` of a card: it is a toggle only while something is selected. */
export const getPressedState = (
  selection: CardSelection,
  instance: SelectableInstance,
) => {
  if (!selection.isMode()) {
    return undefined;
  }

  return selection.isSelected(instance) ? 'true' : 'false';
};

/** Marks what stands for a place of the selection: the focus comes back to it. */
export const SELECT_PLACE_ATTRIBUTE = 'data-select-place';

/** Gives the focus to the card of a place, or to `fallback` when it is out of sight. */
export const focusPlace = (
  page: Element | undefined,
  place: string | undefined,
  fallback: HTMLElement | undefined,
) => {
  const marked = [
    ...(page?.querySelectorAll<HTMLElement>(`[${SELECT_PLACE_ATTRIBUTE}]`) ??
      []),
  ].find(
    (element) =>
      element.getAttribute(SELECT_PLACE_ATTRIBUTE) === place &&
      !element.closest('[hidden]'),
  );

  // The block is marked around its checkbox, a card on its button.
  (marked?.querySelector<HTMLElement>('input') ?? marked ?? fallback)?.focus();
};
