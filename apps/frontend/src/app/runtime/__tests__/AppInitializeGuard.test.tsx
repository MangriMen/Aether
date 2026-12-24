import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

const platformWindow = vi.hoisted(() => ({
  showWindow: vi.fn(() => Promise.resolve()),
}));
const log = vi.hoisted(() => ({ logError: vi.fn() }));

vi.mock('@/platform/window', () => platformWindow);
vi.mock('@/shared/log', () => log);

import { AppInitializeGuard } from '../AppInitializeGuard';

let dispose: (() => void) | undefined;

const mount = () => {
  const container = document.createElement('div');
  dispose = render(
    () => (
      <AppInitializeGuard>
        <span>app</span>
      </AppInitializeGuard>
    ),
    container,
  );
  flush();

  return container;
};

describe('AppInitializeGuard', () => {
  afterEach(() => {
    dispose?.();
    dispose = undefined;
    log.logError.mockClear();
  });

  it('should_expose_window_methods', async () => {
    mount();

    await vi.waitFor(() =>
      expect(window._AETHER_?.toggleDebug).toBeTypeOf('function'),
    );
  });

  it('should_render_the_children_only_after_the_window_is_shown', async () => {
    let show = () => {};
    platformWindow.showWindow.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        show = resolve;
      }),
    );

    const container = mount();

    expect(container.textContent).toBe('');

    show();

    await vi.waitFor(() => expect(container.textContent).toBe('app'));
  });

  it('should_render_the_children_when_showing_the_window_fails', async () => {
    const error = new Error('no window');
    platformWindow.showWindow.mockRejectedValueOnce(error);

    const container = mount();

    await vi.waitFor(() => expect(container.textContent).toBe('app'));
    expect(log.logError).toHaveBeenCalledWith(error);
  });
});
