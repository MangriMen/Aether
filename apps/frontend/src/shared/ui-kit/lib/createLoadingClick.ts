import type { JSX } from '@solidjs/web';

type ClickHandler = JSX.EventHandlerUnion<HTMLButtonElement, MouseEvent>;

/**
 * The `onClick` of a button that is not `disabled` while it is loading, as that drops the focus
 * of the keyboard. A press then does what it does on a disabled one: nothing, a link and a form
 * around it included.
 */
export const createLoadingClick =
  (
    isLoading: () => boolean | undefined,
    onClick: () => ClickHandler | undefined,
  ): JSX.EventHandler<HTMLButtonElement, MouseEvent> =>
  (event) => {
    if (isLoading()) {
      event.preventDefault();
      event.stopPropagation();

      return;
    }

    const handler = onClick();

    if (typeof handler === 'function') {
      handler(event);
    } else {
      handler?.[0](handler[1], event);
    }
  };
