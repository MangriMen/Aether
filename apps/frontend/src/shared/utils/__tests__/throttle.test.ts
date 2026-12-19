import { createRoot } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { throttle } from '../throttle';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('throttle', () => {
  it('does not call the callback immediately', () => {
    const callback = vi.fn();
    const throttled = throttle(callback, 100);

    throttled(1);

    expect(callback).not.toHaveBeenCalled();
  });

  it('calls the callback after the wait with the last arguments', () => {
    const callback = vi.fn();
    const throttled = throttle(callback, 100);

    throttled(1);
    throttled(2);
    vi.advanceTimersByTime(100);

    expect(callback).toHaveBeenCalledExactlyOnceWith(2);
  });

  it('collapses a series of calls inside the window into one', () => {
    const callback = vi.fn();
    const throttled = throttle(callback, 100);

    throttled();
    vi.advanceTimersByTime(50);
    throttled();
    vi.advanceTimersByTime(40);
    throttled();
    vi.advanceTimersByTime(1000);

    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('starts a new window after the callback fires', () => {
    const callback = vi.fn();
    const throttled = throttle(callback, 100);

    throttled(1);
    vi.advanceTimersByTime(100);
    throttled(2);
    vi.advanceTimersByTime(99);

    expect(callback).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(1);

    expect(callback).toHaveBeenCalledTimes(2);
    expect(callback).toHaveBeenLastCalledWith(2);
  });

  it('cancels the pending call on clear', () => {
    const callback = vi.fn();
    const throttled = throttle(callback, 100);

    throttled();
    throttled.clear();
    vi.advanceTimersByTime(1000);

    expect(callback).not.toHaveBeenCalled();
  });

  it('cancels the pending call when the owner is disposed', () => {
    const callback = vi.fn();
    const dispose = createRoot((disposeRoot) => {
      throttle(callback, 100)();

      return disposeRoot;
    });

    dispose();
    vi.advanceTimersByTime(1000);

    expect(callback).not.toHaveBeenCalled();
  });

  it('works outside of an owner', () => {
    const callback = vi.fn();

    expect(() => {
      throttle(callback, 100)();
      vi.advanceTimersByTime(100);
    }).not.toThrow();
    expect(callback).toHaveBeenCalledTimes(1);
  });
});
