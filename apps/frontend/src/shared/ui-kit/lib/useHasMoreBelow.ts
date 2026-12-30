import { createEffect, createSignal } from 'solid-js';

/** Whether a scrolling element has content under its lower edge. */
export const useHasMoreBelow = () => {
  const [element, setElement] = createSignal<HTMLElement>();
  const [hasMoreBelow, setHasMoreBelow] = createSignal(false);

  createEffect(element, (scroller) => {
    if (!scroller) {
      return;
    }

    const measure = () => {
      const below =
        scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
      setHasMoreBelow(below > 1);
    };

    scroller.addEventListener('scroll', measure, { passive: true });
    // The window shrinks the element; loading and unfolding change only what is inside it.
    const resizes = new ResizeObserver(measure);
    resizes.observe(scroller);
    const changes = new MutationObserver(measure);
    changes.observe(scroller, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
    });
    measure();

    return () => {
      scroller.removeEventListener('scroll', measure);
      resizes.disconnect();
      changes.disconnect();
    };
  });

  return [hasMoreBelow, setElement] as const;
};
