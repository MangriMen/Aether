import { onSettled } from 'solid-js';

import { scrollFaster } from './altScroll';

const handleWheel = (event: WheelEvent) => {
  // Ctrl is zoom. A prevented wheel is taken, by the scroll lock of a menu or a dialog among
  // others. One that cannot be cancelled is scrolled by the browser already.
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
