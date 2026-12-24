import { render } from '@solidjs/web';
import { afterEach, describe, expect, it, vi } from 'vitest';

const getVersion = vi.hoisted(() => vi.fn<() => Promise<string>>());

vi.mock('@tauri-apps/api/app', () => ({ getVersion }));

import { AppVersion } from '../AppVersion';

let dispose: (() => void) | undefined;

const renderVersion = () => {
  const container = document.createElement('div');
  document.body.append(container);

  dispose = render(() => <AppVersion data-testid='version' />, container);

  return container;
};

const versionText = (container: HTMLElement) =>
  container.querySelector('[data-testid="version"]')?.textContent;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
  getVersion.mockReset();
  vi.restoreAllMocks();
});

describe('AppVersion', () => {
  it('should show the app version once it is read', async () => {
    let resolveVersion!: (version: string) => void;
    getVersion.mockReturnValue(
      new Promise((resolve) => {
        resolveVersion = resolve;
      }),
    );

    const container = renderVersion();
    await Promise.resolve();

    expect(versionText(container)).toBe('Aether ');

    resolveVersion('1.2.3');

    await vi.waitFor(() => {
      expect(versionText(container)).toBe('Aether 1.2.3');
    });
  });

  it('should show the app name when the version cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    getVersion.mockRejectedValue(new Error('boom'));

    const container = renderVersion();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(versionText(container)).toBe('Aether ');
  });
});
