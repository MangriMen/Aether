import { createMemo, createSignal } from 'solid-js';

import { isBrokenItem } from '@/features/instance';

import {
  addInstances,
  getInstancesOf,
  getRange,
  getSelectionKey,
  keepKnown,
  toggleKey,
  type SelectableInstance,
  type SelectionPlace,
} from '../model/selection';

export type PressModifiers = Pick<
  MouseEvent,
  'ctrlKey' | 'metaKey' | 'shiftKey'
>;

const NONE: ReadonlySet<string> = new Set();

/**
 * The instances marked on the home page. Marks of hidden ones are remembered, but an action is
 * only to take what `visible` has.
 */
export const useInstanceSelection = (
  /** Not with only a few instances: then nothing is selected, and nothing stays so. */
  isEnabled: () => boolean,
  /** All of them; nothing while a list is not read, as its marks are not to be dropped. */
  instances: () => readonly SelectableInstance[] | undefined,
  /** The cards in sight and the block, in the order of the screen. */
  places: () => readonly SelectionPlace[],
  /** While the selected ones are being removed: the marks stay as they are. */
  isFrozen: () => boolean,
) => {
  const knownKeys = createMemo(() => {
    const all = instances();

    return all && new Set(all.map(getSelectionKey));
  });

  // What goes from the lists goes from the selection.
  const [selected, setSelected] = createSignal<ReadonlySet<string>>(
    (previous = NONE) => {
      if (!isEnabled()) {
        return NONE;
      }

      const known = knownKeys();

      return known ? keepKnown(previous, known) : previous;
    },
  );

  /** Where the last press was: a range starts there. */
  let anchor: string | undefined;

  const isMode = () => selected().size > 0;

  const isSelected = (instance: SelectableInstance) =>
    selected().has(getSelectionKey(instance));

  const onScreen = createMemo(() => getInstancesOf(places()));

  /** What is marked and in sight: what an action takes. */
  const visible = createMemo(() => onScreen().filter(isSelected));

  /** What "Select all" takes: a damaged one may be whole, with its worlds. */
  const selectable = createMemo(() =>
    onScreen().filter((instance) => !isBrokenItem(instance)),
  );

  const toggle = (instance: SelectableInstance, place: string) => {
    if (!isEnabled() || isFrozen()) {
      return;
    }

    anchor = place;
    setSelected((was) => toggleKey(was, getSelectionKey(instance)));
  };

  /** Takes the press of a card for the selection; `false` leaves it to the card. */
  const press = (
    instance: SelectableInstance,
    place: string,
    modifiers: PressModifiers,
  ) => {
    if (!isEnabled()) {
      return false;
    }

    if (isFrozen()) {
      // Taken and dropped: a press that marks is not to open the page instead.
      return (
        isMode() || modifiers.shiftKey || modifiers.ctrlKey || modifiers.metaKey
      );
    }

    if (modifiers.shiftKey) {
      // A range is not to start at a press of a selection that is over.
      const range = getRange(places(), isMode() ? anchor : undefined, {
        place,
        instance,
      });
      anchor = place;
      setSelected((was) => addInstances(was, range));
      return true;
    }

    if (modifiers.ctrlKey || modifiers.metaKey || isMode()) {
      toggle(instance, place);
      return true;
    }

    return false;
  };

  return {
    isEnabled,
    isMode,
    isSelected,
    toggle,
    press,
    /** Ctrl+Space: taken on the way down, so that the button is not pressed by it too. */
    keyDown: (
      event: KeyboardEvent,
      instance: SelectableInstance,
      place: string,
    ) => {
      if (event.code !== 'Space' || !event.ctrlKey || !isEnabled()) {
        return;
      }

      event.preventDefault();

      if (!event.repeat) {
        toggle(instance, place);
      }
    },
    /** Whether the instance is in sight on the page. */
    isOnScreen: (instance: SelectableInstance) =>
      onScreen().some((other) => other.id === instance.id),
    visible,
    hiddenCount: () => selected().size - visible().length,
    selectableCount: () => selectable().length,
    canSelectMore: () => !selectable().every(isSelected),
    isFrozen,
    /** Whether the marks are to be seen: while frozen, only those of a selection. */
    canMark: () => isEnabled() && (isMode() || !isFrozen()),
    selectAll: () => {
      if (!isFrozen()) {
        setSelected((was) => addInstances(was, selectable()));
      }
    },
    clear: () => {
      if (!isFrozen()) {
        setSelected(NONE);
      }
    },
    /**
     * Where the focus comes back to: the last pressed place when it is marked, else the first
     * marked one on the screen.
     */
    returnPlace: () => {
      const marked = places().filter(({ instance }) => isSelected(instance));

      return (marked.find(({ place }) => place === anchor) ?? marked[0])?.place;
    },
  };
};

export type InstanceSelection = ReturnType<typeof useInstanceSelection>;
