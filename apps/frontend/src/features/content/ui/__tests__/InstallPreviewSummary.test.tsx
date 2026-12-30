import { createSignal, flush } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type {
  ContentInstallParamsDto,
  ContentInstallPreviewDto,
} from '@/platform/bindings/instance';
import type * as Ipc from '@/platform/ipc';

import { deferredCalls, setupQueryTest } from '@/test/queryTest';
import { waitForText, waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({
  previewContentInstall:
    vi.fn<(payload: unknown) => Promise<ContentInstallPreviewDto>>(),
  getContent: vi.fn(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    instanceCommands: { ...original.instanceCommands, ...commands },
  };
});

import { getPreviewPayload } from '../../model/getPreviewPayload';
import { InstallPreviewSummary } from '../InstallPreviewSummary';

const queryTest = setupQueryTest();
const previews = deferredCalls(commands.previewContentInstall);
const providerId = { pluginId: 'aether', capabilityId: 'modrinth' };

const payload = (contentVersion: string): ContentInstallParamsDto => ({
  type: 'atomic',
  data: {
    instanceId: 'instance',
    gameVersion: '1.21.1',
    loader: 'fabric',
    contentId: 'mod',
    contentType: 'mod',
    contentVersion,
    providerId,
  },
});

const mount = () => {
  const [version, setVersion] = createSignal('first');
  const { container } = queryTest.mount(() => (
    <InstallPreviewSummary
      payload={payload(version())}
      providerId={providerId}
    />
  ));

  return { container, setVersion };
};

const answer = (
  ...dependencies: ContentInstallPreviewDto['dependencies']
): ContentInstallPreviewDto => ({ dependencies });

beforeEach(() => {
  commands.getContent
    .mockReset()
    .mockImplementation(({ contentId }: { contentId: string }) =>
      Promise.resolve({ name: contentId }),
    );
});

describe('InstallPreviewSummary', () => {
  it('names what happens to each needed mod', async () => {
    const { container } = mount();

    await previews.answer(
      0,
      answer(
        { contentId: 'Added', status: 'install' },
        { contentId: 'There', status: 'installed' },
        { contentId: 'Other', status: 'other_version' },
        { contentId: 'Off', status: 'disabled' },
        { contentId: 'Gone', status: 'missing' },
        { contentId: 'Foe', status: 'incompatible' },
      ),
    );

    await waitForText(container, 'Added');
    const groups = [...container.querySelectorAll('p')].map((title) => [
      title.textContent,
      title.parentElement!.querySelector('li')!.textContent,
    ]);
    expect(groups).toEqual([
      ['Not found for this instance:', 'Gone'],
      ['Installed, but disabled:', 'Off'],
      ['Does not work with:', 'Foe'],
      ['Installed along with it:', 'Added'],
      ['Installed in another version:', 'Other'],
      ['Already installed:', 'There'],
    ]);
  });

  it('shows the answer about the last choice only', async () => {
    const { container, setVersion } = mount();

    setVersion('second');
    flush();
    await previews.answer(
      1,
      answer({ contentId: 'New library', status: 'install' }),
    );
    await previews.answer(
      0,
      answer({ contentId: 'Old library', status: 'install' }),
    );

    await waitForText(container, 'New library');
    expect(container.textContent).not.toContain('Old library');
  });

  it.each(['shaderpack', 'resourcepack'] as const)(
    'should name the mod that a %s needs',
    async (contentType) => {
      const { container } = queryTest.mount(() => (
        <InstallPreviewSummary
          payload={getPreviewPayload({
            item: { id: 'pack', contentType },
            contentVersion: undefined,
            providerId,
            instanceId: 'instance',
            instance: { gameVersion: '1.21.1', loader: 'fabric' },
          })}
          providerId={providerId}
        />
      ));

      await previews.answer(
        0,
        answer({ contentId: 'Iris', status: 'install' }),
      );

      await waitForText(container, 'Installed along with it:');
      await waitForText(container, 'Iris');
    },
  );

  it('shows nothing where the source names nothing the mod needs', async () => {
    const { container } = mount();

    await previews.answer(0, answer());

    await waitUntil(() => expect(container.textContent).toBe(''));
  });
});
