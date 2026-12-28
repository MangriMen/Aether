import { createRoot, createSignal, flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createDelayedFlag } from '../createDelayedFlag';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

// Effects start on flush after the root has returned, so the timers are driven from outside it.
const setup = () => {
  const result = createRoot((dispose) => {
    const [source, setSource] = createSignal(true);
    const flag = createDelayedFlag(source, 150);

    return { flag, setSource, dispose };
  });
  flush();

  return result;
};

describe('createDelayedFlag', () => {
  it('stays off while the source resolves within the delay', () => {
    const { flag, setSource, dispose } = setup();

    vi.advanceTimersByTime(100);
    flush();
    expect(flag()).toBe(false);

    setSource(false);
    flush();
    vi.advanceTimersByTime(500);
    flush();

    expect(flag()).toBe(false);
    dispose();
  });

  it('turns on after the delay and off as soon as the source does', () => {
    const { flag, setSource, dispose } = setup();

    vi.advanceTimersByTime(150);
    flush();
    expect(flag()).toBe(true);

    setSource(false);
    flush();
    expect(flag()).toBe(false);
    dispose();
  });
});
