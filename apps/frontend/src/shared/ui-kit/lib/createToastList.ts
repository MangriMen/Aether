import { createEffect, flush } from 'solid-js';

import { createMediaQuery } from '@/shared/utils';

import type { ToastEntry, ToastStack } from './createToastStack';

import { getToastLimit } from '../model/toastStack';

/** A window lower than this has room for one toast only. */
const LOW_WINDOW = '(max-height: 559px)';

/** What the list of toasts does: folding, closing and keeping the newest in sight. */
export const createToastList = (
  stack: ToastStack,
  /** Gives the focus back to where it was before the list. */
  leave: () => void,
) => {
  const isLowWindow = createMediaQuery(LOW_WINDOW);
  let list: HTMLElement | undefined;
  let scroll: HTMLElement | undefined;

  createEffect(isLowWindow, (low) => {
    stack.setLimit(getToastLimit(low));
  });

  createEffect(stack.overflows, (overflows) => {
    if (!overflows) {
      stack.collapse();
    }
  });

  // The list is scrolled from its bottom, where the newest is.
  const showNewest = () => {
    if (scroll) {
      scroll.scrollTop = 0;
    }
  };

  // A held list stays put, and goes to what came meanwhile once it is let go.
  let newestShown = -1;
  createEffect(
    () =>
      [
        Math.max(-1, ...stack.entries().map((entry) => entry.id)),
        stack.isHeld(),
      ] as const,
    ([newest, isHeld]) => {
      if (!isHeld && newest > newestShown) {
        newestShown = newest;
        queueMicrotask(showNewest);
      }
    },
  );

  const find = (id: number) =>
    list?.querySelector<HTMLElement>(`[data-toast-id="${id}"]`);

  const closeByUser = (entry: ToastEntry) => {
    entry.dismiss();
    entry.close();
  };

  // A listener of the list itself: a dialog below listens on the document and would close too.
  // Escape on a toast closes it, elsewhere in the list it leaves the list.
  const handleEscape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') {
      return;
    }

    const id = (event.target as Element)
      .closest('[data-toast-id]')
      ?.getAttribute('data-toast-id');
    const entry = stack.entries().find((other) => String(other.id) === id);

    event.stopPropagation();
    event.preventDefault();

    // A held key would go on through the toasts that were not read.
    if (event.repeat) {
      return;
    }

    if (entry) {
      closeByUser(entry);
    } else {
      leave();
    }
  };

  return {
    setList: (el: HTMLElement) => {
      list = el;
      el.addEventListener('keydown', handleEscape);
    },
    setScroll: (el: HTMLElement) => {
      scroll = el;
    },
    /** Opens all the toasts, or folds them back. */
    toggle: (event: MouseEvent) => {
      if (stack.expanded()) {
        stack.collapse();
        return;
      }

      const first = stack.foldedIds()[0];
      stack.expand();
      flush();

      // A mouse click moves no focus: it would hold the timers once the pointer is gone. It
      // keeps the newest in sight instead.
      if (event.detail !== 0) {
        showNewest();
      } else if (first !== undefined) {
        find(first)?.focus();
      }
    },
    closeAll: () => {
      for (const entry of stack.entries()) {
        // One already on its way out was closed or has timed out.
        if (!find(entry.id)?.hasAttribute('data-closed')) {
          closeByUser(entry);
        }
      }
    },
  };
};
