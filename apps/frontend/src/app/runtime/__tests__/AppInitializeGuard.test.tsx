import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/platform/window', () => ({
  showWindow: vi.fn(() => Promise.resolve()),
}));

import { AppInitializeGuard } from '../AppInitializeGuard';

let dispose: (() => void) | undefined;

describe('AppInitializeGuard', () => {
  afterEach(() => {
    dispose?.();
    dispose = undefined;
  });

  it('should_expose_window_methods', async () => {
    dispose = render(
      () => <AppInitializeGuard />,
      document.createElement('div'),
    );
    flush();

    await vi.waitFor(() =>
      expect(window._AETHER_?.toggleDebug).toBeTypeOf('function'),
    );
  });
});
