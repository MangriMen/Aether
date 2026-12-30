import { useBeforeLeave, useLocation } from '@solidjs/router';
import { onSettled } from 'solid-js';

import { getKeptTop, keepTop, stampEntry } from '../model/scrollMemory';

/**
 * Brings what scrolls back to where it was when Back or Forward returns to its page. Give it the
 * element by the ref it returns.
 */
export const useScrollMemory = () => {
  const location = useLocation();

  let scroller: HTMLElement | undefined;

  const keep = () => {
    // After Back or Forward the address leaves the page first, and the page stands a moment
    // longer, waiting for a transition: the entry shown by then is not its own.
    if (
      scroller &&
      decodeURI(window.location.pathname) === decodeURI(location.pathname)
    ) {
      keepTop(stampEntry(), scroller.scrollTop);
    }
  };

  // Before the frame a transition captures: the picture flies to where its card really is.
  onSettled(() => {
    const element = scroller;

    if (!element) {
      return;
    }

    // Only read here: a page opened by a press is up before its own entry is.
    const top = getKeptTop(element);

    if (top !== undefined) {
      element.scrollTop = top;
    }

    element.addEventListener('scroll', keep, { passive: true });

    return () => element.removeEventListener('scroll', keep);
  });

  // A dialog with an address of its own is another entry over the same list, and may be left
  // with no scroll in it. Back and Forward are numbers here, and have moved on already.
  useBeforeLeave((event) => {
    if (typeof event.to === 'string') {
      keep();
    }
  });

  return (element: HTMLElement) => (scroller = element);
};
