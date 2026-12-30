import { createEffect, flush } from 'solid-js';

import { createMediaQuery } from '@/shared/utils';

import type { ToastEntry, ToastStack } from './createToastStack';

import { getToastLimit } from '../model/toastStack';

/** A window lower than this has room for one toast only. */
const LOW_WINDOW = '(max-height: 559px)';

/** What the list of toasts does: folding, closing and keeping the newest in sight. */
export const createToastList = (stack: ToastStack) => {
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

  // What is new is at the bottom: an expanded list scrolls there.
  createEffect(
    () => Math.max(-1, ...stack.entries().map((entry) => entry.id)),
    () => {
      queueMicrotask(() => {
        if (scroll) {
          scroll.scrollTop = scroll.scrollHeight;
        }
      });
    },
  );

  const find = (id: number) =>
    list?.querySelector<HTMLElement>(`[data-toast-id="${id}"]`);

  const closeByUser = (entry: ToastEntry) => {
    entry.dismiss();
    entry.close();
  };

  // A listener of the list itself: a dialog below listens on the document and would close too.
  const handleEscape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') {
      return;
    }

    const id = (event.target as Element)
      .closest('[data-toast-id]')
      ?.getAttribute('data-toast-id');
    const entry = stack.entries().find((other) => String(other.id) === id);

    if (entry) {
      event.stopPropagation();
      event.preventDefault();
      closeByUser(entry);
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
    expand: () => {
      const first = stack.foldedIds()[0];
      stack.expand();
      flush();

      if (first !== undefined) {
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
