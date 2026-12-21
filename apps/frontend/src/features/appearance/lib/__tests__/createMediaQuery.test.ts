import { createRoot, flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createMediaQuery } from '../createMediaQuery';

type ChangeListener = (event: MediaQueryListEvent) => void;

const mockMatchMedia = (initial: boolean) => {
  const listeners = new Set<ChangeListener>();
  const addEventListener = vi.fn((_type: string, listener: ChangeListener) => {
    listeners.add(listener);
  });
  const removeEventListener = vi.fn(
    (_type: string, listener: ChangeListener) => {
      listeners.delete(listener);
    },
  );

  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: initial, addEventListener, removeEventListener })),
  );

  return {
    listeners,
    removeEventListener,
    emit: (matches: boolean) => {
      for (const listener of listeners) {
        listener({ matches } as MediaQueryListEvent);
      }
    },
  };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('createMediaQuery', () => {
  it('starts with the current match state', () => {
    mockMatchMedia(true);

    const matches = createRoot((dispose) => {
      const result = createMediaQuery('(prefers-reduced-motion: reduce)');
      dispose();

      return result;
    });

    expect(matches()).toBe(true);
  });

  it('updates when the media query changes', () => {
    const media = mockMatchMedia(false);

    const { matches, dispose } = createRoot((dispose) => ({
      matches: createMediaQuery('(prefers-reduced-motion: reduce)'),
      dispose,
    }));

    expect(matches()).toBe(false);

    // The change event fires outside any owner, as in the browser.
    media.emit(true);
    flush();

    expect(matches()).toBe(true);

    dispose();
  });

  it('removes the listener on dispose', () => {
    const media = mockMatchMedia(false);

    createRoot((dispose) => {
      createMediaQuery('(prefers-reduced-motion: reduce)');

      expect(media.listeners.size).toBe(1);

      dispose();
    });

    expect(media.removeEventListener).toHaveBeenCalledOnce();
    expect(media.listeners.size).toBe(0);
  });
});
