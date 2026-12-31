import { platform } from '@tauri-apps/plugin-os';
import { flush } from 'solid-js';

import { clearPageFlightMark, markPageFlight } from '@/features/appearance';
import { logError } from '@/shared/log';

import { carryIsland, findPlaceOnPage } from './flightElements';
import { pairFlights, type FlightPlace } from './flightPairs';
import { passPress } from './passPress';

// A window that is not being drawn never asks for the update: the navigation does not wait.
const UPDATE_WAIT_MS = 100;

export type FlightStart = {
  /** The id of the instance or the mod that flies. */
  subjectId: string;
  from: FlightPlace<HTMLElement>;
  /** Performs the navigation. */
  navigate: () => void;
  /** Back or Forward: the address has changed already, and the router waits to be told. */
  isPop: boolean;
  /** Runs right after the new page is in place. */
  onArrived: () => void;
  /** Runs when the flight is over, or has given way before it began. */
  onEnd?: () => void;
};

/**
 * Flies the picture of an instance from one page to the next with a view transition. Only the
 * flying elements are captured: the rest of the window stays alive and takes presses.
 */
export const createFlightTransition = () => {
  let named: HTMLElement[] = [];
  let current: ViewTransition | undefined;
  // The navigation that has not been performed yet: only the last one asked for is.
  let waiting: { update: () => void; pop?: () => void } | undefined;

  const name = (element: HTMLElement, value: string) => {
    element.style.viewTransitionName = value;
    named.push(element);
  };

  let stopPassingPress: (() => void) | undefined;

  const unname = () => {
    for (const element of named) {
      element.style.viewTransitionName = '';
    }

    named = [];
    stopPassingPress?.();
    stopPassingPress = undefined;
  };

  /**
   * Drops the flight going on and the navigation waiting for it. A waiting Back or Forward is
   * performed at once, unless `isToldAnyway`: a later one tells the router where it is.
   */
  const cancel = (isToldAnyway = false) => {
    const pop = waiting?.pop;
    waiting = undefined;
    current?.skipTransition();
    current = undefined;
    unname();

    if (pop && !isToldAnyway) {
      pop();
      flush();
    }
  };

  const start = ({
    subjectId,
    from,
    navigate,
    isPop,
    onArrived,
    onEnd,
  }: FlightStart) => {
    cancel();

    for (const [part, element] of Object.entries(from)) {
      name(element, `flight-${part}`);
    }

    const update = () => {
      clearTimeout(timer);

      if (waiting?.update !== update) {
        return;
      }

      waiting = undefined;
      // The old state is captured by now, and an element kept on screen must not keep a name
      // that is about to be given to another.
      unname();
      navigate();
      flush();
      onArrived();

      const flights = pairFlights(from, findPlaceOnPage(subjectId));

      if (!flights.length) {
        transition.skipTransition();
        return;
      }

      for (const flight of flights) {
        name(flight.to, flight.name);
        carryIsland(flight);

        if (flight.name === 'flight-action') {
          stopPassingPress = passPress(flight.to, () =>
            transition.skipTransition(),
          );
        }
      }
    };

    waiting = { update, pop: isPop ? navigate : undefined };
    const timer = setTimeout(() => {
      update();
      transition.skipTransition();
    }, UPDATE_WAIT_MS);

    // Only WebKitGTK is known to take the app down here.
    if (platform() === 'linux') {
      markPageFlight();
    }

    const transition = document.startViewTransition(update);
    current = transition;

    // Skipped by the next one, or by the browser: nothing to report.
    transition.ready.catch(() => {});
    transition.updateCallbackDone.catch((err: unknown) => {
      logError('Could not change the page', err);
    });

    void transition.finished
      .catch(() => {})
      .then(() => {
        if (current === transition) {
          current = undefined;
          unname();
        }

        // Otherwise a newer flight is on, and the mark is its own.
        if (!current) {
          clearPageFlightMark();
        }

        onEnd?.();
      });
  };

  /** Whether a navigation asked for has not been performed yet. */
  const isWaiting = () => waiting !== undefined;

  return { start, cancel, isWaiting };
};
