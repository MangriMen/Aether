import { hasOpenDialog } from '@/shared/ui-kit';
import { areAnimationsDisabled } from '@/shared/utils';

import { findSource, PAGE_SELECTOR } from './flightElements';
import { createFlightTransition } from './flightTransition';
import { getFlyingInstance, getPageIdentity } from './pageIdentity';

const FADE_MS = 160;

// Without view transitions the pages change at once, the quiet fade included.
const canAnimate = (): boolean =>
  typeof document.startViewTransition === 'function' &&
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
    ?.animate?.([{ opacity: 0 }, { opacity: 1 }], {
      duration: FADE_MS,
      easing: 'ease-out',
    });
};

export type PageTurnOptions = {
  /** The address of the page shown now. */
  getPath: () => string;
  /** The sidebar lies over the page, and the pictures on it. */
  isSidebarOver: () => boolean;
};

/** Decides how one page gives way to another. */
export const createPageTurn = (options: PageTurnOptions) => {
  const flight = createFlightTransition();
  let pressed: Element | undefined;

  /**
   * Call before the page changes. `true`: a flight has taken `navigate` over and calls it
   * itself; `false`: the caller goes on as usual.
   */
  const turn = (to: string, navigate: () => void): boolean => {
    // Whatever was on the way gives way to the last one asked for.
    flight.cancel();

    const press = pressed;
    pressed = undefined;

    const from = getPageIdentity(options.getPath());
    const next = getPageIdentity(to);

    if (from.key === next.key || !canAnimate()) {
      return false;
    }

    const instanceId = getFlyingInstance(from, next);
    const source =
      instanceId && !isCovered() && !options.isSidebarOver()
        ? findSource(instanceId, press)
        : {};

    if (instanceId && (source.picture || source.island)) {
      flight.start({ instanceId, from: source, navigate, onArrived: fadeIn });

      return true;
    }

    fadeIn();

    return false;
  };

  return {
    turn,
    press: (element: Element) => {
      pressed = element;
    },
    cancel: flight.cancel,
  };
};
