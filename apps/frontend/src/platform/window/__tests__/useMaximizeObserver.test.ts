import type { Accessor } from 'solid-js';

import { createRoot, flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  onResize: undefined as (() => void) | undefined,
  resolveListen: undefined as (() => void) | undefined,
  unlisten: vi.fn(),
  maximized: true,
  isMaximized: vi.fn(),
}));

vi.mock('@tauri-apps/api/webviewWindow', () => ({
  getCurrentWebviewWindow: () => ({
    isMaximized: mocks.isMaximized,
    onResized: (handler: () => void) =>
      new Promise<() => void>((resolve) => {
        mocks.onResize = handler;
        mocks.resolveListen = () => resolve(mocks.unlisten);
      }),
  }),
}));

import { useMaximizeObserver } from '../useMaximizeObserver';

const THROTTLE_MS = 400;

const mount = () => {
  const result = createRoot((dispose) => {
    const isMaximized = useMaximizeObserver(THROTTLE_MS);
    return { dispose, isMaximized } as {
      dispose: () => void;
      isMaximized: Accessor<boolean>;
    };
  });
  // The listener starts on flush, not inside the root.
  flush();

  return result;
};

beforeEach(() => {
  vi.useFakeTimers();
  mocks.onResize = undefined;
  mocks.resolveListen = undefined;
  mocks.maximized = true;
  mocks.unlisten.mockClear();
  mocks.isMaximized.mockReset();
  mocks.isMaximized.mockImplementation(() => Promise.resolve(mocks.maximized));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('useMaximizeObserver', () => {
  it('should_follow_the_window_when_it_is_maximized_and_restored', async () => {
    const { dispose, isMaximized } = mount();
    expect(isMaximized()).toBe(false);

    mocks.resolveListen!();
    await vi.runAllTimersAsync();
    expect(isMaximized()).toBe(true);

    mocks.maximized = false;
    mocks.onResize!();
    await vi.runAllTimersAsync();
    expect(isMaximized()).toBe(false);

    dispose();
  });

  it('should_drop_a_pending_resize_and_stop_listening_when_unmounted', async () => {
    const { dispose } = mount();
    mocks.resolveListen!();
    await vi.runAllTimersAsync();
    mocks.isMaximized.mockClear();

    mocks.onResize!();
    dispose();
    await vi.advanceTimersByTimeAsync(THROTTLE_MS);

    expect(mocks.unlisten).toHaveBeenCalledOnce();
    expect(mocks.isMaximized).not.toHaveBeenCalled();
  });

  it('should_stop_listening_when_unmounted_before_the_listener_is_set', async () => {
    const { dispose } = mount();
    dispose();
    mocks.resolveListen!();
    await vi.runAllTimersAsync();

    expect(mocks.unlisten).toHaveBeenCalledOnce();
    expect(mocks.isMaximized).not.toHaveBeenCalled();
  });
});
