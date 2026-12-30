import { flush } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { CreatedInstanceDto } from '@/platform/bindings/instance';
import type * as Ipc from '@/platform/ipc';
import type * as UiKit from '@/shared/ui-kit';

import { deferred } from '@/test/deferred';
import { setupQueryTest } from '@/test/queryTest';
import { letMutationsRun, waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({
  createWithContent: vi.fn(),
  create: vi.fn(),
  installContent: vi.fn(),
  list: vi.fn(),
}));
const showToast = vi.hoisted(() => vi.fn());

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    instanceCommands: { ...original.instanceCommands, ...commands },
  };
});

vi.mock('@/shared/ui-kit', async (importOriginal) => ({
  ...(await importOriginal<typeof UiKit>()),
  showToast,
}));

import { useContentInstallStore } from '../../model/contentInstallStore';
import {
  useCreateAndInstallContent,
  usePendingContentInstalls,
  type NewInstanceInstall,
} from '../contentMutations';

const queryTest = setupQueryTest();

const providerId = { pluginId: 'aether', capabilityId: 'modrinth' };

const request = (): NewInstanceInstall => ({
  instance: {
    name: 'Fabric 1.21',
    gameVersion: '1.21',
    modLoader: 'fabric',
    loaderVersion: undefined,
    iconPath: undefined,
  },
  item: { id: 'sodium', name: 'Sodium', contentType: 'mod' },
  providerId,
});

const created = (contentInstalled: boolean): CreatedInstanceDto => ({
  instanceId: 'new-id',
  contentInstalled,
  installedAs: contentInstalled ? 'mod' : null,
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
  showToast.mock.calls.map((call) => (call[0] as UiKit.ShowToastParams).title);

beforeEach(() => {
  commands.createWithContent.mockReset().mockResolvedValue(created(true));
  commands.create.mockReset();
  commands.installContent.mockReset();
  commands.list.mockReset().mockResolvedValue([]);
  showToast.mockReset();

  const [, setStore] = useContentInstallStore();
  setStore((store) => {
    store.installs = {};
  });
  flush();
});

describe('useCreateAndInstallContent', () => {
  it('asks for the instance and its content at once, with the data of the form', async () => {
    const creation = deferred<CreatedInstanceDto>();
    commands.createWithContent.mockReturnValue(creation.promise);
    const { run, pending } = mount();

    void run();

    // The game comes first: the card of the content is busy, no listed instance is.
    await waitUntil(() =>
      expect(pending()).toEqual([
        { contentId: 'sodium', instanceId: null, notInstanceIds: [] },
      ]),
    );

    // The backend names the instance from here on.
    const [, setStore] = useContentInstallStore();
    setStore((store) => {
      store.installs['first'] = {
        installId: 'first',
        providerId,
        contentId: 'sodium',
        instanceId: 'new-id',
      };
    });
    flush();
    expect(pending()).toEqual([]);

    creation.resolve(created(true));

    await waitUntil(() => expect(titles()).toContain('Installed: Sodium'));
    expect(commands.createWithContent).toHaveBeenCalledExactlyOnceWith(
      request().instance,
      {
        contentId: 'sodium',
        contentVersion: undefined,
        providerId,
        contentType: 'mod',
        contentName: 'Sodium',
      },
    );
    expect(commands.create).not.toHaveBeenCalled();
    expect(commands.installContent).not.toHaveBeenCalled();
  });

  it.each([
    ['fails', new Error('no disk'), ['Failed to create instance']],
    ['is called off', cancelled, []],
  ])('reports the creation alone when it %s', async (_, error, reported) => {
    commands.createWithContent.mockRejectedValue(error);
    const { run } = mount();

    await run();
    await letMutationsRun();
    flush();

    expect(titles().slice(1)).toEqual(reported);
  });

  it('leaves it to the event to tell that the content is not installed', async () => {
    commands.createWithContent.mockResolvedValue(created(false));
    const { run } = mount();

    await run();
    await letMutationsRun();
    flush();

    expect(titles()).toEqual(['Creating instance “Fabric 1.21”']);
  });
});
