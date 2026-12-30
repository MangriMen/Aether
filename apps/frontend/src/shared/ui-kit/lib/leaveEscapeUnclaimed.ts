/**
 * Kobalte's collections claim Escape even when they do nothing with it, and a dialog around
 * them then ignores the key. To be called before the collection's own handler.
 */
export const leaveEscapeUnclaimed = (event: KeyboardEvent) => {
  if (event.key === 'Escape') {
    event.preventDefault = () => {};
  }
};
