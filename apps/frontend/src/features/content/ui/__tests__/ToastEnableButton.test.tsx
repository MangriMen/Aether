import { afterEach, describe, expect, it, vi } from 'vitest';

import type * as Errors from '@/features/errors';
import type * as Ipc from '@/platform/ipc';

import { setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';
import { WithRunningInstances } from '@/test/WithRunningInstances';

import { ToastEnableButton } from '../ToastEnableButton';

const ipc = vi.hoisted(() => ({
  enableContents: vi.fn(),
  listContent: vi.fn(),
}));
const showError = vi.hoisted(() => vi.fn());

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<typeof Ipc>()),
  instanceCommands: {
    enableContents: ipc.enableContents,
    listContent: ipc.listContent,
  },
}));

vi.mock('@/features/errors', async (importOriginal) => ({
  ...(await importOriginal<typeof Errors>()),
  showError,
}));

const view = setupQueryTest();

const paths = ['mods/a.jar', 'mods/b.jar'];

const mount = () => {
  const page = view.mount(() => (
    <WithRunningInstances>
      <ToastEnableButton instanceId='instance' contentPaths={paths} />
    </WithRunningInstances>
  ));

  return page.container.querySelector('button')!;
};

afterEach(() => {
  vi.resetAllMocks();
});

describe('ToastEnableButton', () => {
  it('should enable every file with one press and say so', async () => {
    ipc.enableContents.mockResolvedValue(null);
    ipc.listContent.mockResolvedValue({
      'mods/a.jar': { disabled: false },
      'mods/b.jar': { disabled: false },
    });
    const button = mount();
    expect(button.textContent).toBe('Enable all');

    button.click();

    await waitUntil(() => expect(button.textContent).toBe('Enabled'));
    expect(ipc.enableContents).toHaveBeenCalledWith('instance', paths);
  });

  it('should not say enabled of a file that is not there', async () => {
    ipc.enableContents.mockResolvedValue(null);
    ipc.listContent.mockResolvedValue({ 'mods/a.jar': { disabled: false } });
    const button = mount();

    button.click();

    await waitUntil(() =>
      expect(button.textContent).toBe('Files not found: 1'),
    );
  });

  it('should not call enabling failed when only the check of it failed', async () => {
    ipc.enableContents.mockResolvedValue(null);
    ipc.listContent.mockRejectedValue('unreadable');
    const button = mount();

    button.click();

    await waitUntil(() =>
      expect(showError).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          title: 'Could not check that the files are enabled',
        }),
      ),
    );
  });

  it('should stay pressable when enabling fails, and tell the error', async () => {
    ipc.enableContents.mockRejectedValue('held');
    const button = mount();

    button.click();

    await waitUntil(() => expect(showError).toHaveBeenCalled());
    await waitUntil(() =>
      expect(button.getAttribute('aria-disabled')).toBeNull(),
    );
    expect(button.textContent).toBe('Enable all');
    expect(ipc.listContent).not.toHaveBeenCalled();
  });
});
