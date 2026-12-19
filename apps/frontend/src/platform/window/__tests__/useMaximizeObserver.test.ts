import { createRoot } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  onResize: undefined as (() => void) | undefined,
  resolveListen: undefined as (() => void) | undefined,
  unlisten: vi.fn(),
  updateMaximize: vi.fn(),
}));

vi.mock('@tauri-apps/api/webviewWindow', () => ({
  getCurrentWebviewWindow: () => ({
    isMaximized: () => Promise.resolve(true),
    onResized: (handler: () => void) =>
      new Promise<() => void>((resolve) => {
        mocks.onResize = handler;
        mocks.resolveListen = () => resolve(mocks.unlisten);
      }),
  }),
}));

vi.mock('../window', () => ({ updateMaximize: mocks.updateMaximize }));

import { useMaximizeObserver } from '../useMaximizeObserver';

const THROTTLE_MS = 400;

const mount = () =>
  createRoot((dispose) => {
    useMaximizeObserver(THROTTLE_MS);
    return dispose;
  });

beforeEach(() => {
  vi.useFakeTimers();
  mocks.onResize = undefined;
  mocks.resolveListen = undefined;
  mocks.unlisten.mockClear();
  mocks.updateMaximize.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('useMaximizeObserver', () => {
  it('should_drop_a_pending_resize_and_stop_listening_when_unmounted', async () => {
    const dispose = mount();
    mocks.resolveListen!();
    await vi.runAllTimersAsync();
    mocks.updateMaximize.mockClear();

    mocks.onResize!();
    dispose();
    await vi.advanceTimersByTimeAsync(THROTTLE_MS);

    expect(mocks.unlisten).toHaveBeenCalledOnce();
    expect(mocks.updateMaximize).not.toHaveBeenCalled();
  });

  it('should_stop_listening_when_unmounted_before_the_listener_is_set', async () => {
    const dispose = mount();
    dispose();
    mocks.resolveListen!();
    await vi.runAllTimersAsync();

    expect(mocks.unlisten).toHaveBeenCalledOnce();
    expect(mocks.updateMaximize).not.toHaveBeenCalled();
  });
});
