import { createEffect, createSignal, untrack } from 'solid-js';

import type { ToastStack } from './createToastStack';

/**
 * Holds the toasts in place while the pointer or the focus is on the list, so that a new one
 * does not fold away or move what is being read or about to be pressed.
 */
export const createToastHold = (stack: ToastStack) => {
  let list: HTMLElement | undefined;
  const [isPointed, setPointed] = createSignal(false, { ownedWrite: true });
  let pointed = false;
  let focused = false;

  const update = () => {
    if (pointed || focused) {
      stack.hold();
    } else {
      stack.release();
    }
  };

  const point = (value: boolean) => {
    pointed = value;
    setPointed(value);
    update();
  };

  const keepTarget = (target: EventTarget | null) => {
    const id = (target as Element)
      .closest('[data-toast-id]')
      ?.getAttribute('data-toast-id');

    if (id !== undefined && id !== null) {
      stack.keep(Number(id));
    }
  };

  createEffect(
    () => stack.entries().length,
    (count, previous) => {
      if (count === 0) {
        focused = false;
        untrack(() => point(false));
      } else if (previous !== undefined && count < previous && pointed) {
        // A list that shrank from under the pointer tells nothing until the pointer moves.
        queueMicrotask(() => {
          if (!list?.matches(':hover')) {
            point(false);
          }
        });
      }
    },
  );

  return {
    /** The gaps of a pointed list take the pointer too: crossing one must not let go. */
    isPointed,
    setList: (el: HTMLElement) => {
      list = el;
      el.addEventListener('pointerover', (event) => {
        point(true);
        keepTarget(event.target);
      });
      el.addEventListener('pointerleave', () => point(false));
      el.addEventListener('focusin', (event) => {
        focused = true;
        update();
        keepTarget(event.target);
      });
      el.addEventListener('focusout', () => {
        // Later: a closed toast loses the focus before it is moved on to the next one.
        setTimeout(() => {
          focused = el.contains(document.activeElement);
          update();
        });
      });
    },
  };
};
