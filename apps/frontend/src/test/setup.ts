import { OBSERVE } from 'solid-js';
import { afterEach, expect } from 'vitest';

// A value read where nothing tracks it does not follow its source. Solid only warns, and the
// warnings pile up unread, so the test that causes one fails. Where the read is meant to happen
// once, say so with `untrack` and why.
const untrackedReads: string[] = [];

// Without diagnostics the check below would pass whatever the code reads.
if (!OBSERVE) {
  throw new Error('Solid is loaded without its diagnostics');
}

OBSERVE.diagnostics.subscribe((event) => {
  if (event.code === 'STRICT_READ_UNTRACKED') {
    untrackedReads.push(`${event.message} (at ${event.loc ?? 'unknown'})`);
  }
});

afterEach(() => {
  expect(untrackedReads.splice(0)).toEqual([]);
});

// jsdom does not implement scrollTo, and the scroll lock in Kobalte calls it on unlock,
// which makes jsdom print "Not implemented" for every dialog or select test
window.scrollTo = () => {};

// jsdom has no layout and no ResizeObserver, which the fill of the selected tab needs
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
