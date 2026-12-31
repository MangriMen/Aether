import { platform } from '@tauri-apps/plugin-os';

import type { DialogFlight } from '@/shared/page-flight';

import { hasOpenDialog } from '@/shared/ui-kit';
import { areAnimationsDisabled } from '@/shared/utils';

import { findSource, PAGE_SELECTOR } from './flightElements';
import { createFlightTransition } from './flightTransition';
import { flyFromDialog } from './flyFromDialog';
import { getFlyingSubject, getPageIdentity } from './pageIdentity';

const FADE_MS = 160;

// Without view transitions the pages change at once, the quiet fade included. WebKitGTK has
// them, but on some systems even an empty one crashes or hangs the app: there the user has to
// turn them on.
const canAnimate = (isOnForLinux: boolean): boolean =>
  typeof document.startViewTransition === 'function' &&
  (platform() !== 'linux' || isOnForLinux) &&
  !document.hidden &&
  !areAnimationsDisabled() &&
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// The flying pictures are drawn above everything: over an open dialog or menu none flies.
const isCovered = (): boolean =>
  hasOpenDialog() ||
  !!document.querySelector('[role="menu"]:not([data-closed])');

const fadeIn = () => {
  document
    .querySelector(PAGE_SELECTOR)
    // Not from nothing: a transparent window would blink to what is behind it.
    ?.animate?.([{ opacity: 0.4 }, { opacity: 1 }], {
      duration: FADE_MS,
      easing: 'ease-out',
    });
};

export type PageTurnOptions = {
  /** The address of the page shown now. */
  getPath: () => string;
  /** The sidebar lies over the page, and the pictures on it. */
  isSidebarOver: () => boolean;
  /** The setting that lets the pictures fly on Linux. */
  isOnForLinux: () => boolean;
};

/** Decides how one page gives way to another. */
export const createPageTurn = (options: PageTurnOptions) => {
  const flight = createFlightTransition();
  let pressed: Element | undefined;

  /**
   * Call before the page changes. `true`: a flight has taken `navigate` over and calls it
   * itself; `false`: the caller goes on as usual. `isPop`: Back or Forward.
   */
  const turn = (to: string, navigate: () => void, isPop = false): boolean => {
    // Back that stays on its page closes a dialog over it: a flight already landing is left be.
    const isStay =
      isPop &&
      getPageIdentity(options.getPath()).key === getPageIdentity(to).key;

    // Whatever was on the way gives way to the last one asked for.
    if (!isStay || flight.isWaiting()) {
      flight.cancel(isPop);
    }

    // Back and Forward are not what was last pressed on the page.
    const press = isPop ? undefined : pressed;
    pressed = undefined;

    const from = getPageIdentity(options.getPath());
    const next = getPageIdentity(to);

    // Two instances share one page component: its island changes in place, in its own motion.
    if (
      from.key === next.key ||
      (from.instanceId && next.instanceId) ||
      !canAnimate(options.isOnForLinux())
    ) {
      return false;
    }

    const subjectId = getFlyingSubject(from, next);
    const source =
      subjectId && !isCovered() && !options.isSidebarOver()
        ? findSource(subjectId, press)
        : {};

    if (subjectId && (source.picture || source.island || source.action)) {
      flight.start({
        subjectId,
        from: source,
        navigate,
        isPop,
        onArrived: fadeIn,
      });

      return true;
    }

    fadeIn();

    return false;
  };

  /** The flight out of the window that creates an instance, over the home page. */
  const prepareDialogFlight = (): DialogFlight | undefined => {
    const isHome = () => getPageIdentity(options.getPath()).key === 'home';

    if (!canAnimate(options.isOnForLinux()) || !isHome()) {
      return undefined;
    }

    // Looked at again: the card takes a moment to come.
    return (request) =>
      isHome() && !options.isSidebarOver() && flyFromDialog(flight, request);
  };

  return {
    turn,
    prepareDialogFlight,
    press: (element: Element) => {
      pressed = element;
    },
    // On the way out: there is no router to tell.
    cancel: () => flight.cancel(true),
  };
};
