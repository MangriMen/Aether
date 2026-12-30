const isOver = (element: Element, event: PointerEvent): boolean => {
  const rect = element.getBoundingClientRect();

  return (
    event.clientX >= rect.left &&
    event.clientX <= rect.right &&
    event.clientY >= rect.top &&
    event.clientY <= rect.bottom
  );
};

/**
 * A captured element takes no presses. One made where `button` is landing ends the flight with
 * `land` and reaches the button. Returns what stops the watch.
 */
export const passPress = (
  button: HTMLElement,
  land: () => void,
): (() => void) => {
  const handleDown = (down: PointerEvent) => {
    if (
      down.button !== 0 ||
      !down.isPrimary ||
      (down.target instanceof Node && button.contains(down.target)) ||
      !isOver(button, down)
    ) {
      return;
    }

    land();

    // Apart from the watch: the flight is over before the pointer is up.
    const release = new AbortController();
    const options = { capture: true, signal: release.signal };
    window.addEventListener(
      'pointerup',
      (up) => {
        release.abort();

        // A menu or a dialog may have come over the button by now.
        if (
          button.contains(document.elementFromPoint(up.clientX, up.clientY))
        ) {
          button.focus();
          button.click();
        }
      },
      options,
    );
    window.addEventListener('pointercancel', () => release.abort(), options);
  };

  window.addEventListener('pointerdown', handleDown, true);

  return () => window.removeEventListener('pointerdown', handleDown, true);
};
