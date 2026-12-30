import { useBeforeLeave, useLocation } from '@solidjs/router';
import { createEffect, onSettled, type Accessor } from 'solid-js';

import { getKeptTop, keepTop, stampEntry } from './scrollMemory';

/** What the user does to the list themselves. */
const OWN_MOVES = ['wheel', 'pointerdown', 'keydown'] as const;

export type ScrollMemoryOptions = {
  /** What is scrolled, `undefined` while it is not there: the place waits for it. */
  content?: Accessor<unknown>;
};

/**
 * Brings what scrolls back to where it was when Back or Forward returns to its page. Give it the
 * element by `ref`; `toTop` is for new content in the same element.
 */
export const useScrollMemory = ({
  content = () => true,
}: ScrollMemoryOptions = {}) => {
  const location = useLocation();
  const isThere = () => content() !== undefined;

  let scroller: HTMLElement | undefined;
  // The place to go to once the content is there.
  let waiting: number | undefined;

  const giveUp = () => {
    waiting = undefined;
  };

  const restore = () => {
    if (!scroller || waiting === undefined) {
      return;
    }

    // No further than the content goes by now.
    scroller.scrollTop = Math.max(
      0,
      Math.min(waiting, scroller.scrollHeight - scroller.clientHeight),
    );
    giveUp();
  };

  const keep = () => {
    // After Back or Forward the address leaves the page first, and the page stands a moment
    // longer, waiting for a transition: the entry shown by then is not its own. While the place
    // still waits, what is on screen says nothing about it.
    if (
      scroller &&
      waiting === undefined &&
      decodeURI(window.location.pathname) === decodeURI(location.pathname)
    ) {
      keepTop(stampEntry(), location.pathname, scroller.scrollTop);
    }
  };

  // Before the frame a transition captures: the picture flies to where its card really is.
  onSettled(() => {
    const element = scroller;

    if (!element) {
      return;
    }

    const page = location.pathname;

    // Only read here: a page opened by a press is up before its own entry is.
    waiting = getKeptTop(page);

    if (isThere()) {
      restore();
    }

    element.addEventListener('scroll', keep, { passive: true });

    // Not `scroll`: content that shrinks for a moment scrolls the list by itself.
    for (const move of OWN_MOVES) {
      element.addEventListener(move, giveUp, { passive: true });
    }

    return () => {
      element.removeEventListener('scroll', keep);

      for (const move of OWN_MOVES) {
        element.removeEventListener(move, giveUp);
      }
    };
  });

  createEffect(content, (current) => {
    if (current !== undefined) {
      restore();
    }
  });

  useBeforeLeave((event) => {
    // A dialog with an address of its own is another entry over the same list, and may be left
    // with no scroll in it.
    if (typeof event.to === 'string') {
      keep();
      return;
    }

    // A Back that only closed a dialog is undone: the page is not going anywhere.
    if (event.defaultPrevented) {
      return;
    }

    // Back and Forward are numbers here, and the history has moved on already. Between the entries
    // of one page the page stays, and what is in it changes right after this: the place of the
    // entry come to waits for that. A popstate listener of our own would be too late.
    const page = location.pathname;

    if (decodeURI(window.location.pathname) === decodeURI(page)) {
      waiting = getKeptTop(page);
    }
  });

  return {
    ref: (element: HTMLElement) => {
      scroller = element;
    },
    toTop: () => {
      giveUp();

      if (scroller) {
        scroller.scrollTop = 0;
      }
    },
  };
};
