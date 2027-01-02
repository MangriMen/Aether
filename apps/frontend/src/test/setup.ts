import { OBSERVE } from 'solid-js';
import { afterAll, afterEach, expect } from 'vitest';

// A value read where nothing tracks it does not follow its source. Solid only warns, and the
// warnings pile up unread, so the test that causes one fails. Where the read is meant to happen
// once, say so with `untrack` and why.
const untrackedReads: string[] = [];

// Without diagnostics the check below would pass whatever the code reads.
if (!OBSERVE) {
  throw new Error('Solid is loaded without its diagnostics');
}

/** The first line of the app in the stack: a read in an effect callback has no owners to name. */
const sourceLine = () => {
  const limit = Error.stackTraceLimit;
  Error.stackTraceLimit = 50;
  const stack = new Error('untracked read').stack;
  Error.stackTraceLimit = limit;

  return stack
    ?.split('\n')
    .find((line) => /frontend\/src\/(?!test\/setup)/.test(line))
    ?.trim()
    .replace(/^at /, '');
};

OBSERVE.diagnostics.subscribe((event) => {
  if (event.code === 'STRICT_READ_UNTRACKED') {
    // The owners are there more often than the location: they name the components.
    const where = event.ownerPath?.join(' > ') ?? event.loc ?? sourceLine();

    untrackedReads.push(`${event.message} (in ${where ?? 'unknown'})`);
  }
});

const expectNoUntrackedReads = () => {
  expect(untrackedReads.splice(0)).toEqual([]);
};

afterEach(expectNoUntrackedReads);
// For what is read after the last test: in the cleanup of a file.
afterAll(expectNoUntrackedReads);

// jsdom does not implement scrollTo, and the scroll lock in Kobalte calls it on unlock,
// which makes jsdom print "Not implemented" for every dialog or select test
window.scrollTo = () => {};

// jsdom has no layout and no ResizeObserver, which the fill of the selected tab needs
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
