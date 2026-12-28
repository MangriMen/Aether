import { beforeEach, describe, expect, it, vi } from 'vitest';

const appWindow = vi.hoisted(() => ({ maximized: false }));

vi.mock('@tauri-apps/api/webviewWindow', () => ({
  getCurrentWebviewWindow: () => ({
    isMaximized: () => Promise.resolve(appWindow.maximized),
    maximize: async () => {
      appWindow.maximized = true;
    },
    unmaximize: async () => {
      appWindow.maximized = false;
    },
  }),
}));

import { toggleMaximize } from '../window';

describe('toggleMaximize', () => {
  beforeEach(() => {
    appWindow.maximized = false;
  });

  it('maximizes a restored window', async () => {
    await toggleMaximize();

    expect(appWindow.maximized).toBe(true);
  });

  it('restores a maximized window', async () => {
    appWindow.maximized = true;

    await toggleMaximize();

    expect(appWindow.maximized).toBe(false);
  });
});
