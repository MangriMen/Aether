import { onSettled } from 'solid-js';

import { scrollFaster } from './altScroll';

const handleWheel = (event: WheelEvent) => {
  // Ctrl is zoom. A prevented wheel is taken, by the scroll lock of a menu or a dialog among
  // others. One that cannot be cancelled is scrolled by the browser already: a run of events stays
  // so when its first was let through. Chromium starts a new run for a mouse wheel when the
  // modifiers change, but not for a touchpad swipe, so Alt pressed mid-swipe acts from the next.
  if (
    !event.altKey ||
    event.ctrlKey ||
    event.defaultPrevented ||
    !event.cancelable ||
    !(event.target instanceof Element)
  ) {
    return;
  }

  if (scrollFaster(event.target, event)) {
    event.preventDefault();
  }
};

/** Alt held down scrolls faster, everywhere. */
export const useAltScroll = () => {
  onSettled(() => {
    // On the window: after the scroll locks, which listen on the document.
    window.addEventListener('wheel', handleWheel, { passive: false });

    return () => window.removeEventListener('wheel', handleWheel);
  });
};
