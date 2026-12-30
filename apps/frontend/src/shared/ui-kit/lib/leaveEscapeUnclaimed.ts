/**
 * Kobalte's collections claim Escape even when they do nothing with it, and a dialog around
 * them then ignores the key. To be their `onKeyDown`, which runs before their own handler;
 * `onKeyDown` is the one of the caller.
 */
export const leaveEscapeUnclaimed = (
  event: KeyboardEvent,
  onKeyDown: unknown,
) => {
  if (event.key === 'Escape') {
    event.preventDefault = () => {};
  }

  if (typeof onKeyDown === 'function') {
    onKeyDown(event);
  }
};
