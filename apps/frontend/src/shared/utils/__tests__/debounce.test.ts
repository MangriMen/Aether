import { createRoot } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { debounce } from '../debounce';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('debounce', () => {
  it('calls once with the last arguments after a quiet wait', () => {
    const callback = vi.fn();
    const debounced = debounce(callback, 100);

    debounced(1);
    vi.advanceTimersByTime(99);
    debounced(2);
    vi.advanceTimersByTime(99);

    expect(callback).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);

    expect(callback).toHaveBeenCalledExactlyOnceWith(2);
  });

  it('forgets the pending call on clear', () => {
    const callback = vi.fn();
    const debounced = debounce(callback, 100);

    debounced();
    debounced.clear();
    debounced.callAndClear();
    vi.advanceTimersByTime(1000);

    expect(callback).not.toHaveBeenCalled();
  });

  it('makes the pending call at once and only once on callAndClear', () => {
    const callback = vi.fn();
    const debounced = debounce(callback, 100);

    debounced(1);
    debounced.callAndClear();

    expect(callback).toHaveBeenCalledExactlyOnceWith(1);

    debounced.callAndClear();
    vi.advanceTimersByTime(1000);

    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('keeps a call scheduled by the callback that callAndClear runs', () => {
    const callback = vi.fn((value: number) => {
      if (value === 1) {
        debounced(2);
      }
    });
    const debounced = debounce(callback, 100);

    debounced(1);
    debounced.callAndClear();
    vi.advanceTimersByTime(100);

    expect(callback).toHaveBeenCalledTimes(2);
    expect(callback).toHaveBeenLastCalledWith(2);
  });

  it('cancels the pending call when the owner is disposed', () => {
    const callback = vi.fn();
    const dispose = createRoot((disposeRoot) => {
      debounce(callback, 100)();

      return disposeRoot;
    });

    dispose();
    vi.advanceTimersByTime(1000);

    expect(callback).not.toHaveBeenCalled();
  });
});
