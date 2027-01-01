import { makePersisted } from '@solid-primitives/storage';
import { createEffect, createSignal } from 'solid-js';

import { createMediaQuery } from '../../utils';

/** Too narrow to give the names their own column: they go over what is beside them. */
const NARROW_QUERY = '(max-width: 900px)';

/** Ctrl+B. By the key, not the letter it types: the shortcut works in any layout. */
const isToggleListShortcut = (event: KeyboardEvent) =>
  event.code === 'KeyB' &&
  (event.ctrlKey || event.metaKey) &&
  !event.altKey &&
  !event.shiftKey;

export type CollapsibleListOptions = {
  /** Where the choice is kept. Read once. */
  storageKey: string;
  /** What is shown until the user says otherwise. */
  isExpandedByDefault: () => boolean;
};

/**
 * A list that collapses to its icons. On a narrow window it is collapsed and expands over what
 * is beside it; its user closes it then, on Escape or a press outside.
 */
export const createCollapsibleList = (options: CollapsibleListOptions) => {
  const isNarrow = createMediaQuery(NARROW_QUERY);

  // `null` until the user presses the button.
  const [choice, setChoice] = makePersisted(
    createSignal<boolean | null>(null),
    { name: options.storageKey },
  );
  // Never kept: over the page, the list is open only for as long as it is used.
  const [isOverlayOpen, setIsOverlayOpen] = createSignal(false);

  const isOverlay = () => isNarrow() && isOverlayOpen();
  const isExpanded = () =>
    isNarrow() ? isOverlayOpen() : (choice() ?? options.isExpandedByDefault());

  const toggle = () => {
    if (isNarrow()) {
      setIsOverlayOpen((open) => !open);
    } else {
      setChoice(!isExpanded());
    }
  };

  const dismiss = () => {
    setIsOverlayOpen(false);
  };

  /** Toggles on Ctrl+B, and says whether the key was it. */
  const handleShortcut = (event: KeyboardEvent) => {
    if (!isToggleListShortcut(event)) {
      return false;
    }

    event.preventDefault();

    if (!event.repeat) {
      toggle();
    }

    return true;
  };

  // Widening the window, or narrowing it again.
  createEffect(isNarrow, dismiss);

  return { isExpanded, isOverlay, toggle, dismiss, handleShortcut };
};
