import type { Component } from 'solid-js';

import { useBeforeLeave, useLocation } from '@solidjs/router';
import { onSettled } from 'solid-js';

import { setDialogFlightHandler } from '@/shared/page-flight';

import { useSidebar } from '../sidebar/SidebarProvider';
import { createPageTurn } from './createPageTurn';
import { setPopHandler } from './withPageTransitions';

/** Animates the change of pages. Draws nothing; call under the router and the sidebar. */
export const PageTransitions: Component = () => {
  const location = useLocation();
  const sidebar = useSidebar();

  const page = createPageTurn({
    getPath: () => location.pathname,
    isSidebarOver: () => sidebar.isOverlay(),
  });

  useBeforeLeave((event) => {
    // A replaced address is the same visit, and a number is Back or Forward.
    if (
      typeof event.to !== 'string' ||
      event.options?.replace ||
      event.defaultPrevented
    ) {
      return;
    }

    if (page.turn(event.to, () => event.retry(true))) {
      event.preventDefault();
    }
  });

  onSettled(() => {
    const handleClick = (event: MouseEvent) => {
      if (event.target instanceof Element) {
        page.press(event.target);
      }
    };

    window.addEventListener('click', handleClick, true);
    const resetPopHandler = setPopHandler((show) => {
      if (!page.turn(window.location.pathname, show, true)) {
        show();
      }
    });

    const resetDialogFlight = setDialogFlightHandler(page.prepareDialogFlight);

    return () => {
      window.removeEventListener('click', handleClick, true);
      resetDialogFlight();
      resetPopHandler();
      page.cancel();
    };
  });

  return null;
};
