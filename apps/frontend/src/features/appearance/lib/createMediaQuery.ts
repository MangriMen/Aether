import type { Accessor } from 'solid-js';

import { createSignal, onCleanup } from 'solid-js';

export const createMediaQuery = (query: string): Accessor<boolean> => {
  if (typeof window === 'undefined' || !window.matchMedia) {
    return () => false;
  }

  const mediaQueryList = window.matchMedia(query);
  const [matches, setMatches] = createSignal(mediaQueryList.matches);

  const handleChange = (event: MediaQueryListEvent) => {
    setMatches(event.matches);
  };

  mediaQueryList.addEventListener('change', handleChange);
  onCleanup(() => {
    mediaQueryList.removeEventListener('change', handleChange);
  });

  return matches;
};
