import { flush } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Settings from '@/features/settings';
import type * as Ipc from '@/platform/ipc';
import type * as UiKit from '@/shared/ui-kit';

import { deferred } from '@/test/deferred';
import { setupQueryTest } from '@/test/queryTest';
import { letMutationsRun, waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({
  create: vi.fn(),
  installContent: vi.fn(),
  list: vi.fn(),
  get: vi.fn(),
}));
const toasts = vi.hoisted(() => ({ show: vi.fn(), close: vi.fn() }));

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    instanceCommands: { ...original.instanceCommands, ...commands },
  };
});

vi.mock('@/features/settings', async (importOriginal) => ({
  ...(await importOriginal<typeof Settings>()),
  useSettingsSearchParams: () => ({ open: vi.fn() }),
}));

vi.mock('@/shared/ui-kit', async (importOriginal) => ({
  ...(await importOriginal<typeof UiKit>()),
  showToast: toasts.show,
  closeToast: toasts.close,
}));

import {
  useCreateAndInstallContent,
  usePendingContentInstalls,
  type NewInstanceInstall,
} from '../contentMutations';

const queryTest = setupQueryTest();

const request = (): NewInstanceInstall => ({
  instance: {
    name: 'Fabric 1.21',
    gameVersion: '1.21',
    modLoader: 'fabric',
    loaderVersion: undefined,
    iconPath: undefined,
  },
  item: { id: 'sodium', name: 'Sodium', contentType: 'mod' },
  providerId: { pluginId: 'aether', capabilityId: 'modrinth' },
});

const cancelled = { type: 'instance', payload: { code: 'CANCELLED' } };

const mount = () => {
  let createAndInstall!: ReturnType<typeof useCreateAndInstallContent>;
  let pending!: ReturnType<typeof usePendingContentInstalls>;

  queryTest.mount(() => {
    createAndInstall = useCreateAndInstallContent();
    pending = usePendingContentInstalls();

    return null;
  });

  return {
    run: () => createAndInstall.mutate(request()).catch(() => {}),
    pending: () => pending(),
  };
};

const titles = () =>
  toasts.show.mock.calls.map(
    (call) => (call[0] as UiKit.ShowToastParams).title,
  );

const lastToast = () => toasts.show.mock.lastCall?.[0] as UiKit.ShowToastParams;

beforeEach(() => {
  commands.create.mockReset().mockResolvedValue('new-id');
  commands.installContent.mockReset().mockResolvedValue(null);
  commands.list.mockReset().mockResolvedValue([]);
  commands.get.mockReset();
  toasts.show.mockReset().mockReturnValue(7);
  toasts.close.mockReset();
});

describe('useCreateAndInstallContent', () => {
  it('installs into the instance it has created, with the data of the form', async () => {
    const creation = deferred<string>();
    commands.create.mockReturnValue(creation.promise);
    const { run, pending } = mount();

    void run();

    // The content waits for the game: its card is busy, no listed instance is.
    await waitUntil(() =>
      expect(pending()).toEqual([
        { contentId: 'sodium', instanceId: null, notInstanceIds: [] },
      ]),
    );
    expect(commands.installContent).not.toHaveBeenCalled();

    creation.resolve('new-id');

    await waitUntil(() => expect(titles()).toContain('Installed: Sodium'));
    expect(commands.installContent).toHaveBeenCalledExactlyOnceWith({
      type: 'atomic',
      data: {
        instanceId: 'new-id',
        gameVersion: '1.21',
        loader: 'fabric',
        contentId: 'sodium',
        contentType: 'mod',
        contentName: 'Sodium',
        contentVersion: undefined,
        providerId: { pluginId: 'aether', capabilityId: 'modrinth' },
      },
    });
    expect(pending()).toEqual([]);
  });

  it.each([
    ['fails', new Error('no disk'), ['Failed to create instance']],
    ['is called off', cancelled, []],
  ])('installs nothing when the creation %s', async (_, error, reported) => {
    commands.create.mockRejectedValue(error);
    const { run } = mount();

    await run();
    await letMutationsRun();
    flush();

    expect(commands.installContent).not.toHaveBeenCalled();
    expect(titles().slice(1)).toEqual(reported);
  });

  it('keeps the instance after a failed install and installs again into it', async () => {
    commands.installContent.mockRejectedValueOnce(new Error('offline'));
    const { run } = mount();

    await run();
    await waitUntil(() =>
      expect(titles()).toContain(
        'Instance “Fabric 1.21” is ready, “Sodium” is not installed',
      ),
    );

    // Updated since: the retry goes by what the instance runs now.
    commands.get.mockResolvedValue({ gameVersion: '1.21.1', loader: 'fabric' });
    // The dialog that started it is long gone by now.
    queryTest.unmountAll();
    const action = lastToast().action as () => HTMLButtonElement;
    const retry = queryTest.mount(() => action()).container;
    retry.querySelector('button')!.click();

    await waitUntil(() => expect(titles()).toContain('Installed: Sodium'));
    expect(toasts.close).toHaveBeenCalledWith(7);
    expect(commands.create).toHaveBeenCalledOnce();
    expect(commands.installContent).toHaveBeenCalledTimes(2);
    expect(commands.installContent.mock.lastCall?.[0]).toMatchObject({
      data: { instanceId: 'new-id', gameVersion: '1.21.1' },
    });
  });

  it('says nothing of an install the user called off', async () => {
    commands.installContent.mockRejectedValue(cancelled);
    const { run } = mount();

    await run();
    await letMutationsRun();
    flush();

    expect(commands.installContent).toHaveBeenCalledOnce();
    expect(titles()).toEqual(['Creating instance “Fabric 1.21”']);
  });
});
