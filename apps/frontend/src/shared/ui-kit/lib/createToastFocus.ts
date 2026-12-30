import { createEffect } from 'solid-js';

import type { ToastStack } from './createToastStack';

/**
 * Keeps the keyboard focus among the toasts when the toast holding it is closed or folded away.
 * An empty list gives the focus back: Kobalte holds the timers for as long as it is inside.
 */
export const createToastFocus = (stack: ToastStack) => {
  let list: HTMLElement | undefined;
  let focused: HTMLElement | undefined;
  let before: HTMLElement | undefined;
  let byPointer = false;

  const isShown = (el: HTMLElement) =>
    el.isConnected && !el.closest('[hidden]');

  const restore = () => {
    const target = before;
    focused = undefined;
    before = undefined;

    if (target?.isConnected) {
      target.focus({ preventScroll: true });
    } else if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  };

  createEffect(
    () => [stack.entries().length, stack.foldedIds().join()] as const,
    ([count]) => {
      // After the toasts are redrawn.
      queueMicrotask(() => {
        const active = document.activeElement;

        if (!focused || !list) {
          return;
        }

        const lost =
          !isShown(focused) &&
          (active === document.body || active === focused || !active);

        if (count === 0 && (lost || list.contains(active))) {
          restore();
        } else if (lost && focused.isConnected) {
          // Folded away by a new toast: Escape must not close one that was not read.
          list.focus({ preventScroll: true });
        } else if (lost) {
          // Closed: on to the newest toast left, so that Escape goes on closing them.
          const next = [
            ...list.querySelectorAll<HTMLElement>(
              '[data-toast-id]:not([hidden], [data-closed])',
            ),
          ].at(-1);

          (next ?? list).focus({ preventScroll: true });
        }
      });
    },
  );

  return {
    setList: (el: HTMLElement) => {
      list = el;
    },
    leave: restore,
    onPointerDown: () => {
      byPointer = true;
    },
    // Of this press only: focus that comes later may well come from the keyboard.
    onPointerUp: () => {
      byPointer = false;
    },
    onFocusIn: (event: FocusEvent) => {
      const from = event.relatedTarget;

      if (from instanceof HTMLElement && !list?.contains(from)) {
        before = from;
      }

      // A click leaves nothing to keep: moving the focus then would only hold the timers.
      focused = byPointer ? undefined : (event.target as HTMLElement);
    },
    onFocusOut: (event: FocusEvent) => {
      const target = event.target as HTMLElement;
      const to = event.relatedTarget;

      if (to instanceof Node && list?.contains(to)) {
        return;
      }

      // A removed or folded element loses the focus too: only leaving a shown one counts.
      queueMicrotask(() => {
        if (!isShown(target) || list?.contains(document.activeElement)) {
          return;
        }

        before = undefined;

        if (focused === target) {
          focused = undefined;
        }
      });
    },
  };
};
