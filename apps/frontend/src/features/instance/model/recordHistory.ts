/** The entries of the history that are known, and where the current one is among them. */
export type KnownHistory = { entries: URL[]; index: number };

/** The router stamps it on every entry it makes. */
const depthOfCurrent = (): number | undefined =>
  (window.history.state as { _depth?: number } | null)?._depth;

/**
 * For a webview without the Navigation API (WebKitGTK 2.50), which tells nothing of the entries
 * around the current one: notes the address of each as the app passes through it. `onMove` is told
 * which way every change of the current entry went.
 *
 * Takes the history of the window over, so it is called once, before the router starts.
 */
export const recordHistory = (onMove: (isForward: boolean) => void) => {
  // By depth, with holes where an entry was made before a reload of the page.
  const addresses: (string | undefined)[] = [];
  let current: number | undefined;

  const note = () => {
    current = depthOfCurrent();

    if (current !== undefined) {
      addresses[current] = window.location.href;
    }
  };

  const push = window.history.pushState.bind(window.history);
  const replace = window.history.replaceState.bind(window.history);

  window.history.pushState = (...args) => {
    push(...args);
    note();

    // A push drops everything ahead.
    addresses.length = current === undefined ? 0 : current + 1;
    onMove(false);
  };

  window.history.replaceState = (...args) => {
    replace(...args);
    note();
    onMove(false);
  };

  window.addEventListener('popstate', () => {
    const from = current;

    note();
    onMove(from !== undefined && current !== undefined && current > from);
  });
  note();

  /** The unbroken run of entries around the current one. */
  return (): KnownHistory | undefined => {
    const depth = depthOfCurrent();

    if (depth === undefined || addresses[depth] === undefined) {
      return undefined;
    }

    let first = depth;
    let last = depth;

    while (first > 0 && addresses[first - 1] !== undefined) {
      first--;
    }

    while (addresses[last + 1] !== undefined) {
      last++;
    }

    return {
      entries: addresses.slice(first, last + 1).map((href) => new URL(href!)),
      index: depth - first,
    };
  };
};
