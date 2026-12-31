import { describe, expect, it, vi } from 'vitest';

import type { ContentInstallPreviewDto } from '@/platform/bindings/instance';
import type * as Ipc from '@/platform/ipc';

import { deferredCalls, setupQueryTest } from '@/test/queryTest';
import { waitForText, waitUntil } from '@/test/waitUntil';
import { WithRunningInstances } from '@/test/WithRunningInstances';

const commands = vi.hoisted(() => ({
  previewContentInstall:
    vi.fn<(payload: unknown) => Promise<ContentInstallPreviewDto>>(),
  enableContents: vi.fn<(id: string, paths: string[]) => Promise<void>>(),
  getContent: vi.fn(),
  listContent: vi.fn(() =>
    Promise.resolve({ 'mods/off.jar': { disabled: false } }),
  ),
}));

const showError = vi.hoisted(() => vi.fn());

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    instanceCommands: { ...original.instanceCommands, ...commands },
  };
});

vi.mock('@/features/errors', () => ({ showError }));

import { InstallPreviewSummary } from '../InstallPreviewSummary';

const queryTest = setupQueryTest();
const previews = deferredCalls(commands.previewContentInstall);
const providerId = { pluginId: 'aether', capabilityId: 'modrinth' };

const mount = async () => {
  commands.getContent.mockImplementation(
    ({ contentId }: { contentId: string }) =>
      Promise.resolve({ name: contentId }),
  );

  const { container } = queryTest.mount(() => (
    <WithRunningInstances>
      <InstallPreviewSummary
        payload={{
          type: 'atomic',
          data: {
            instanceId: 'instance',
            gameVersion: '1.21.1',
            loader: 'fabric',
            contentId: 'mod',
            contentType: 'mod',
            contentVersion: undefined,
            providerId,
          },
        }}
        providerId={providerId}
      />
    </WithRunningInstances>
  ));

  await previews.answer(0, {
    dependencies: [
      { contentId: 'Off', contentPath: 'mods/off.jar', status: 'disabled' },
    ],
  });
  await waitForText(container, 'Off');

  return {
    container,
    button: () =>
      container.querySelector<HTMLButtonElement>('button[data-enable]'),
  };
};

describe('enabling a needed mod', () => {
  it('should enable the file and tell that the mod is there', async () => {
    commands.enableContents.mockReset().mockResolvedValue(undefined);
    const { container, button } = await mount();

    button()!.click();

    await waitForText(container, 'Already installed:');
    expect(commands.enableContents).toHaveBeenCalledWith('instance', [
      'mods/off.jar',
    ]);
    expect(button()).toBeNull();
    expect(container.textContent).not.toContain('disabled');
  });

  it('should keep the button and show the error when enabling fails', async () => {
    commands.enableContents.mockReset().mockRejectedValue(new Error('locked'));
    showError.mockReset();
    const { container, button } = await mount();

    button()!.click();

    await waitUntil(() => expect(showError).toHaveBeenCalled());
    expect(button()).not.toBeNull();
    expect(container.textContent).toContain('Installed, but disabled:');
  });
});
