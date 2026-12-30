import type { RouterHistory } from '@solidjs/router';

/** Turns the page for a Back or Forward the browser has already made. */
export type PopHandler = (show: () => void) => void;

let handlePop: PopHandler = (show) => show();

/** Returns what takes the handler away again. */
export const setPopHandler = (handler: PopHandler): (() => void) => {
  handlePop = handler;

  return () => {
    handlePop = (show) => show();
  };
};

/**
 * Lets a transition hold back what Back and Forward show until the old page is captured. A
 * `navigate()` is caught by `useBeforeLeave` instead, before the address changes.
 */
export const withPageTransitions = (history: RouterHistory): RouterHistory => {
  const { init } = history;

  return {
    ...history,
    init: init && ((notify) => init((value) => handlePop(() => notify(value)))),
  };
};
