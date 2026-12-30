import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import { setupQueryTest } from '@/test/queryTest';

const preview = vi.hoisted(() => vi.fn());

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    instanceCommands: {
      ...original.instanceCommands,
      previewContentInstall: preview,
    },
  };
});

import { PREVIEW_DEADLINE_MS } from '../../api/installPreviewQueries';
import { usePreviewedInstall } from '../usePreviewedInstall';

const queryTest = setupQueryTest();

const press = () => {
  let previewInstall!: ReturnType<typeof usePreviewedInstall>;
  queryTest.mount(() => {
    previewInstall = usePreviewedInstall();

    return null;
  });

  const install = vi.fn();
  void previewInstall({
    item: { id: 'sodium', name: 'Sodium', contentType: 'mod' },
    contentVersion: undefined,
    providerId: { pluginId: 'aether', capabilityId: 'modrinth' },
    instanceId: 'instance',
    instance: { name: 'Survival', gameVersion: '1.21.1', loader: 'fabric' },
  })!(install);

  return install;
};

beforeEach(() => {
  preview.mockReset();
});

describe('usePreviewedInstall', () => {
  it('installs without the preview when it takes too long', async () => {
    vi.useFakeTimers();
    preview.mockReturnValue(new Promise(() => {}));

    const install = press();
    await vi.advanceTimersByTimeAsync(PREVIEW_DEADLINE_MS);

    expect(install).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });

  it('installs when the preview fails', async () => {
    preview.mockRejectedValue(new Error('offline'));

    const install = press();

    await vi.waitFor(() => expect(install).toHaveBeenCalledOnce());
  });
});
