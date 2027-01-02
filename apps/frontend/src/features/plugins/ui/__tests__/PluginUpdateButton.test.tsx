import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Errors from '@/features/errors';
import type * as Ipc from '@/platform/ipc';

import { button, buttonNames } from '@/test/dom';
import { setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

import type { Plugin } from '../../model/plugin';

const mocks = vi.hoisted(() => ({
  checkForUpdates: vi.fn(),
  showError: vi.fn(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<typeof Ipc>()),
  pluginsCommands: { checkForUpdates: mocks.checkForUpdates },
}));
vi.mock('@/features/errors', async (importOriginal) => ({
  ...(await importOriginal<typeof Errors>()),
  showError: mocks.showError,
}));

import { PluginUpdateButton } from '../PluginUpdateButton';

const { mount } = setupQueryTest();

const PLUGIN = { manifest: { metadata: { id: 'p' } } } as unknown as Plugin;

beforeEach(() => {
  mocks.checkForUpdates.mockReset();
  mocks.showError.mockReset();
});

const render = () => {
  const onUpdate = vi.fn();
  const { container } = mount(() => (
    <PluginUpdateButton plugin={PLUGIN} onUpdate={onUpdate} />
  ));

  return { container, onUpdate };
};

describe('PluginUpdateButton', () => {
  it('offers the found release, and asks to update to it', async () => {
    mocks.checkForUpdates.mockResolvedValue({
      hasUpdate: true,
      latestTag: 'v2',
    });
    const { container, onUpdate } = render();

    const check = button(container, 'Check for updates')!;
    check.focus();
    check.click();
    await waitUntil(() => expect(buttonNames(container)).toEqual(['Update']));
    expect(document.activeElement).toBe(button(container, 'Update'));
    button(container, 'Update')!.click();

    expect(onUpdate).toHaveBeenCalledExactlyOnceWith('v2');
    expect(mocks.checkForUpdates.mock.calls[0]![0]).toBe('p');
  });

  it('says the plugin is up to date when there is nothing newer', async () => {
    mocks.checkForUpdates.mockResolvedValue({ hasUpdate: false });
    const { container } = render();

    button(container, 'Check for updates')!.click();

    await waitUntil(() =>
      expect(buttonNames(container)).toEqual(['Up to date']),
    );
  });

  it('reports a failed check and keeps offering one', async () => {
    const err = new Error('offline');
    mocks.checkForUpdates.mockRejectedValue(err);
    const { container } = render();

    button(container, 'Check for updates')!.click();

    await waitUntil(() =>
      expect(mocks.showError).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ err }),
      ),
    );
    expect(buttonNames(container)).toEqual(['Check for updates']);
  });
});
