import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

const platformWindow = vi.hoisted(() => ({
  minimizeWindow: vi.fn(),
  toggleMaximize: vi.fn(),
  closeWindow: vi.fn(),
}));
const log = vi.hoisted(() => ({ logError: vi.fn() }));

vi.mock('@/platform/window', () => ({
  ...platformWindow,
  useIsWindowMaximized: () => () => false,
}));
vi.mock('@/shared/log', () => log);
vi.mock('@/shared/i18n', () => ({
  useTranslation: () => [{ t: (key: string) => key }],
}));

import { WindowControls } from '../WindowControls';

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('WindowControls', () => {
  it.each([
    ['common.minimize', platformWindow.minimizeWindow],
    ['common.maximize', platformWindow.toggleMaximize],
    ['common.close', platformWindow.closeWindow],
  ])('should_log_the_error_when_%s_fails', async (title, action) => {
    const error = new Error(title);
    action.mockRejectedValueOnce(error);
    const container = document.createElement('div');
    document.body.append(container);
    dispose = render(() => <WindowControls />, container);
    flush();

    container
      .querySelector<HTMLButtonElement>(`[aria-label="${title}"]`)
      ?.click();

    await vi.waitFor(() =>
      expect(log.logError).toHaveBeenCalledWith(expect.any(String), error),
    );
  });
});
