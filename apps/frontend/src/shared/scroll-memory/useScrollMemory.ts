import { useBeforeLeave, useLocation } from '@solidjs/router';
import { createEffect, onSettled, type Accessor } from 'solid-js';

import { getKeptTop, keepTop, stampEntry } from './scrollMemory';

/** What the user does to the list themselves. */
const OWN_MOVES = ['wheel', 'pointerdown', 'keydown'] as const;

export type ScrollMemoryOptions = {
  /** Whether what was scrolled is there again: the place waits for it. */
  isReady?: Accessor<boolean>;
};

/**
 * Brings what scrolls back to where it was when Back or Forward returns to its page. Give it the
 * element by `ref`; `toTop` is for new content in the same element.
 */
export const useScrollMemory = ({
  isReady = () => true,
}: ScrollMemoryOptions = {}) => {
  const location = useLocation();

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

  // A scroll of the user's own is not to be undone by a late answer.
  const handleScroll = () => {
    giveUp();
    keep();
  };

  // Before the frame a transition captures: the picture flies to where its card really is.
  onSettled(() => {
    const element = scroller;

    if (!element) {
      return;
    }

    // Only read here: a page opened by a press is up before its own entry is.
    waiting = getKeptTop(location.pathname);

    if (isReady()) {
      restore();
    }

    element.addEventListener('scroll', handleScroll, { passive: true });

    for (const move of OWN_MOVES) {
      element.addEventListener(move, giveUp, { passive: true });
    }

    return () => {
      element.removeEventListener('scroll', handleScroll);

      for (const move of OWN_MOVES) {
        element.removeEventListener(move, giveUp);
      }
    };
  });

  createEffect(isReady, (ready) => {
    if (ready) {
      restore();
    }
  });

  // A dialog with an address of its own is another entry over the same list, and may be left
  // with no scroll in it. Back and Forward are numbers here, and have moved on already.
  useBeforeLeave((event) => {
    if (typeof event.to === 'string') {
      keep();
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
