import { createEffect, createSignal, type Accessor } from 'solid-js';

// How far ahead of the edge of a list its pictures are drawn.
const AHEAD = '200px';

/** The box the element scrolls in: a margin around the window does not reach into it. */
const findScrollParent = (element: Element): Element | null => {
  let parent = element.parentElement;

  while (parent) {
    if (/auto|scroll/.test(getComputedStyle(parent).overflowY)) {
      return parent;
    }

    parent = parent.parentElement;
  }

  return null;
};

/** Whether the element is on the screen or about to come to it. */
export const createVisibility = (
  target: Accessor<Element | undefined>,
): Accessor<boolean> => {
  const [isVisible, setIsVisible] = createSignal(false);

  createEffect(target, (element) => {
    if (!element) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        setIsVisible(entries.at(-1)?.isIntersecting ?? false);
      },
      { root: findScrollParent(element), rootMargin: AHEAD },
    );
    observer.observe(element);

    return () => {
      observer.disconnect();
    };
  });

  return isVisible;
};
