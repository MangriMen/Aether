import { createElementSize } from '@solid-primitives/resize-observer';
import { makePersisted } from '@solid-primitives/storage';
import { createEffect, createSignal, type Accessor } from 'solid-js';

import { hasOpenDialog } from '@/shared/ui-kit';

/** From this width of the catalog the panel stands beside the list, else over it. */
const DOCK_WIDTH = 900;

const OPEN_STORAGE_KEY = 'catalog-filters-open';

// A list opened from the panel or the page takes its own clicks and Escape.
const isInPopup = (target: EventTarget | null) =>
  target instanceof Element &&
  Boolean(target.closest('[data-popper-positioner]'));

export const useFilterPanel = (root: Accessor<HTMLElement | undefined>) => {
  const size = createElementSize(root);
  // No width until it is measured.
  const isDocked = () => !size.width || size.width >= DOCK_WIDTH;

  // Beside the list it is open from the start and the choice is remembered; over the list it
  // waits to be asked for.
  const [isKeptOpen, setKeptOpen] = makePersisted(createSignal(true), {
    name: OPEN_STORAGE_KEY,
  });
  const [isShownOver, setShownOver] = createSignal(false);

  const isOpen = () => (isDocked() ? isKeptOpen() : isShownOver());

  let panel: HTMLElement | undefined;
  let button: HTMLElement | undefined;

  const setOpen = (open: boolean) => {
    if (isDocked()) {
      setKeptOpen(open);
    } else {
      setShownOver(open);
    }
  };

  const close = () => {
    setOpen(false);
    // Once the panel is gone.
    setTimeout(() => button?.focus());
  };

  // What was pressed outside keeps the focus it has taken.
  const closeByPress = () => {
    setOpen(false);
    setTimeout(() => {
      if (!document.activeElement || document.activeElement === document.body) {
        button?.focus();
      }
    });
  };

  const toggle = () => {
    if (isOpen()) {
      setOpen(false);
      return;
    }

    setOpen(true);

    if (!isDocked()) {
      setTimeout(() => panel?.focus());
    }
  };

  createEffect(
    () => !isDocked() && isShownOver(),
    (isOver) => {
      if (!isOver) {
        return;
      }

      const handleKey = (event: KeyboardEvent) => {
        if (
          event.key === 'Escape' &&
          !event.defaultPrevented &&
          !hasOpenDialog() &&
          !isInPopup(event.target)
        ) {
          // One Escape closes one thing: the sidebar over the page skips a taken one.
          event.preventDefault();
          close();
        }
      };

      const handlePress = (event: PointerEvent) => {
        const target = event.target as Node;

        if (
          !panel?.contains(target) &&
          !button?.contains(target) &&
          !hasOpenDialog() &&
          !isInPopup(target)
        ) {
          closeByPress();
        }
      };

      document.addEventListener('keydown', handleKey);
      document.addEventListener('pointerdown', handlePress);

      return () => {
        document.removeEventListener('keydown', handleKey);
        document.removeEventListener('pointerdown', handlePress);
      };
    },
  );

  return {
    isDocked,
    isOpen,
    toggle,
    close,
    setPanel: (element: HTMLElement) => (panel = element),
    setButton: (element: HTMLElement) => (button = element),
  };
};
