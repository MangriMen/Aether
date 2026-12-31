import type { Component } from 'solid-js';

import { useBeforeLeave, useLocation } from '@solidjs/router';
import { onSettled } from 'solid-js';

import { clearPageFlightMark, useThemeContext } from '@/features/appearance';
import { setDialogFlightHandler } from '@/shared/page-flight';

import { useSidebar } from '../sidebar/SidebarProvider';
import { createPageTurn } from './createPageTurn';
import { setPopHandler } from './withPageTransitions';

/** Animates the change of pages. Draws nothing; call under the router and the sidebar. */
export const PageTransitions: Component = () => {
  const location = useLocation();
  const sidebar = useSidebar();
  const [theme] = useThemeContext();

  const page = createPageTurn({
    getPath: () => location.pathname,
    isSidebarOver: () => sidebar.isOverlay(),
    isOnForLinux: () => theme.pageFlights,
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
    // A reload in the middle of a flight is not a crash.
    window.addEventListener('pagehide', clearPageFlightMark);
    const resetPopHandler = setPopHandler((show) => {
      if (!page.turn(window.location.pathname, show, true)) {
        show();
      }
    });

    const resetDialogFlight = setDialogFlightHandler(page.prepareDialogFlight);

    return () => {
      window.removeEventListener('click', handleClick, true);
      window.removeEventListener('pagehide', clearPageFlightMark);
      resetDialogFlight();
      resetPopHandler();
      page.cancel();
    };
  });

  return null;
};
