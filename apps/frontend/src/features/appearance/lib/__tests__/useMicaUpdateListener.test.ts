import { createRoot, flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  windowEffect: 'mica_dark' as string | undefined,
  isLoaded: true,
  mutate: vi.fn(),
}));

vi.mock('@kobalte/core/color-mode', () => ({
  useColorMode: () => ({ colorMode: () => 'dark' }),
}));

vi.mock('@/features/settings', () => ({
  useAppSettings: () => ({
    isSuccess: mocks.isLoaded,
    isRefetchError: false,
    get data() {
      if (!mocks.isLoaded) {
        throw new Error('The data of a query that has not loaded was read');
      }

      return { windowEffect: mocks.windowEffect };
    },
  }),
  useEditAppSettings: () => ({ mutate: mocks.mutate }),
}));

vi.mock('../../model/themeContext', () => ({
  useThemeContext: () => [{ rawTheme: 'dark' }],
}));

import { useMicaUpdateListener } from '../useMicaUpdateListener';

let dispose: (() => void) | undefined;

const run = () => {
  createRoot((d) => {
    dispose = d;
    useMicaUpdateListener();
  });
  // Effects run on flush, not inside createRoot.
  flush();
  vi.advanceTimersByTime(100);
};

beforeEach(() => {
  vi.useFakeTimers();
  mocks.isLoaded = true;
  mocks.mutate.mockClear();
});

afterEach(() => {
  dispose?.();
  dispose = undefined;
  vi.useRealTimers();
});

describe('useMicaUpdateListener', () => {
  it('should not mutate settings when the window effect already matches', () => {
    mocks.windowEffect = 'mica_dark';

    run();

    expect(mocks.mutate).not.toHaveBeenCalled();
  });

  it('should mutate settings when the window effect differs from the theme', () => {
    mocks.windowEffect = 'mica_light';

    run();

    // No per-call callbacks: the hook's options log a failure.
    expect(mocks.mutate).toHaveBeenCalledWith({ windowEffect: 'mica_dark' });
  });

  it('should not read or mutate settings that have not loaded yet', () => {
    mocks.isLoaded = false;
    mocks.windowEffect = 'mica_light';

    run();

    expect(mocks.mutate).not.toHaveBeenCalled();
  });
});
