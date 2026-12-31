import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Settings from '@/features/settings';
import type {
  ContentInstallDto,
  ContentInstallEventKindDto,
} from '@/platform/bindings/instance';
import type * as Ipc from '@/platform/ipc';
import type * as Log from '@/shared/log';
import type * as UiKit from '@/shared/ui-kit';

import { instanceCache } from '@/features/instance';
import { deferred } from '@/test/deferred';
import { setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';
import { WithRunningInstances } from '@/test/WithRunningInstances';

import { useContentInstallStore } from '../../model/contentInstallStore';
import { useContentInstallsListener } from '../useContentInstallsListener';

const ipc = await vi.hoisted(async () => {
  const { createFakeEvent } = await import('@/test/fakeEvent');

  return {
    events: createFakeEvent<ContentInstallEventKindDto>(),
    listContentInstalls: vi.fn<() => Promise<ContentInstallDto[]>>(),
    getContent: vi.fn(),
    list: vi.fn(),
    get: vi.fn(),
    installContent: vi.fn(),
    previewContentInstall: vi.fn(),
  };
});
const showToast = vi.hoisted(() => vi.fn());

vi.mock('@/features/settings', async (importOriginal) => ({
  ...(await importOriginal<typeof Settings>()),
  useSettingsSearchParams: () => ({ open: vi.fn() }),
}));

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<typeof Ipc>()),
  instanceEvents: { contentInstallEventDto: ipc.events.event },
  instanceCommands: {
    listContentInstalls: ipc.listContentInstalls,
    getContent: ipc.getContent,
    list: ipc.list,
    get: ipc.get,
    installContent: ipc.installContent,
    previewContentInstall: ipc.previewContentInstall,
  },
}));

vi.mock('@/shared/ui-kit', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  showToast,
}));

vi.mock('@/shared/log', async (importOriginal) => ({
  ...(await importOriginal<typeof Log>()),
  logError: vi.fn(),
}));

const install: ContentInstallDto = {
  installId: 'first',
  providerId: { pluginId: 'aether', capabilityId: 'modrinth' },
  contentId: 'sodium',
  instanceId: 'instance',
};

const view = setupQueryTest();

const Listener = () => {
  useContentInstallsListener();

  return <div />;
};

const mount = () =>
  view.mount(() => (
    <WithRunningInstances>
      <Listener />
    </WithRunningInstances>
  ));

const installs = () => {
  const [store] = useContentInstallStore();

  return Object.keys(store.installs);
};

/** Lets the listener be registered and the list be asked for. */
const register = async () => {
  ipc.events.register();
  await vi.waitFor(() => expect(ipc.listContentInstalls).toHaveBeenCalled());
};

const finish = () =>
  ipc.events.send({
    ...install,
    type: 'finished',
    missingDependencies: [],
    disabledDependencies: [],
  });

beforeEach(() => {
  const [, setStore] = useContentInstallStore();
  setStore((store) => {
    store.installs = {};
  });
  flush();
});

afterEach(() => {
  ipc.listContentInstalls.mockReset();
  showToast.mockReset();
});

describe('useContentInstallsListener', () => {
  it('fills the store with the installs running when the page was opened', async () => {
    ipc.listContentInstalls.mockResolvedValue([install]);

    mount();
    await register();

    await waitUntil(() => expect(installs()).toEqual(['first']));
  });

  it('reads the contents again for an install that ended before the list came', async () => {
    const list = deferred<ContentInstallDto[]>();
    ipc.listContentInstalls.mockReturnValue(list.promise);
    const reread = vi
      .spyOn(instanceCache.invalidate, 'content')
      .mockResolvedValue();
    mount();
    await register();

    finish();
    list.resolve([install, { ...install, installId: 'second' }]);

    await waitUntil(() => expect(installs()).toEqual(['second']));
    expect(reread).toHaveBeenCalledWith(expect.anything(), 'instance');
  });

  it('tells by name what an ended install went without', async () => {
    ipc.listContentInstalls.mockResolvedValue([]);
    vi.spyOn(instanceCache.invalidate, 'content').mockResolvedValue();
    ipc.getContent.mockImplementation(({ contentId }: { contentId: string }) =>
      contentId === 'gone'
        ? Promise.reject(new Error('not found'))
        : Promise.resolve({ name: `Name of ${contentId}` }),
    );
    ipc.list.mockResolvedValue([{ id: 'instance', name: 'Survival' }]);
    mount();
    await register();

    ipc.events.send({
      ...install,
      type: 'finished',
      missingDependencies: [{ contentId: 'library' }, { contentId: 'gone' }],
      disabledDependencies: [],
    });

    await waitUntil(() =>
      expect(showToast).toHaveBeenCalledExactlyOnceWith({
        title: 'Not everything was found for “Name of sodium”',
        description:
          'Instance “Survival”. Not found: Name of library, a mod without a name. The mod may not work because of this.',
        variant: 'warning',
      }),
    );
  });

  it.each([
    {
      what: 'disabled',
      missing: [],
      title: 'Not everything is enabled for “Name of sodium”',
      description:
        'Instance “Survival”. Installed, but disabled: Name of fabric. The mod may not work because of this.',
    },
    {
      what: 'disabled and not found',
      missing: [{ contentId: 'library' }],
      title: 'Not everything was found for “Name of sodium”',
      description:
        'Instance “Survival”. Not found: Name of library. Installed, but disabled: Name of fabric. The mod may not work because of this.',
    },
  ])(
    'tells by name which needed mods are $what',
    async ({ missing, title, description }) => {
      ipc.listContentInstalls.mockResolvedValue([]);
      vi.spyOn(instanceCache.invalidate, 'content').mockResolvedValue();
      ipc.getContent.mockImplementation(
        ({ contentId }: { contentId: string }) =>
          Promise.resolve({ name: `Name of ${contentId}` }),
      );
      ipc.list.mockResolvedValue([{ id: 'instance', name: 'Survival' }]);
      mount();
      await register();

      ipc.events.send({
        ...install,
        type: 'finished',
        missingDependencies: missing,
        disabledDependencies: [
          {
            contentId: 'fabric',
            contentPath: 'mods/fabric.jar',
            status: 'disabled',
          },
        ],
      });

      await waitUntil(() =>
        expect(showToast).toHaveBeenCalledExactlyOnceWith({
          title,
          description,
          action: expect.any(Function),
          variant: 'warning',
        }),
      );
    },
  );

  it('tells that a new instance is without its content and installs it again', async () => {
    ipc.listContentInstalls.mockResolvedValue([]);
    vi.spyOn(instanceCache.invalidate, 'content').mockResolvedValue();
    ipc.list.mockResolvedValue([{ id: 'instance', name: 'Fabric 1.21' }]);
    ipc.previewContentInstall.mockResolvedValue({ dependencies: [] });
    mount();
    await register();

    ipc.events.send({
      type: 'new_instance_without_content',
      params: {
        contentId: 'sodium',
        contentName: 'Sodium',
        contentType: 'mod',
        providerId: install.providerId,
        instanceId: 'instance',
        gameVersion: '1.21',
        loader: 'fabric',
        skipDependencies: false,
      },
      error: {
        type: 'instance',
        payload: {
          code: 'CONTENT_FOR_GAME_VERSION_NOT_FOUND',
          payload: { gameVersion: '1.21' },
        },
      },
    });

    await waitUntil(() => expect(showToast).toHaveBeenCalledOnce());
    const toast = showToast.mock.lastCall?.[0] as UiKit.ShowToastParams;
    expect(toast.title).toBe(
      'Instance “Fabric 1.21” is ready, “Sodium” is not installed',
    );

    // Updated since: the retry goes by what the instance runs now.
    ipc.get.mockResolvedValue({ gameVersion: '1.21.1', loader: 'fabric' });
    ipc.installContent.mockResolvedValue('mod');
    const action = toast.action as () => HTMLButtonElement;
    view
      .mount(() => action())
      .container.querySelector('button')!
      .click();

    await waitUntil(() =>
      expect(ipc.installContent).toHaveBeenCalledExactlyOnceWith({
        type: 'atomic',
        data: expect.objectContaining({
          instanceId: 'instance',
          contentId: 'sodium',
          gameVersion: '1.21.1',
        }),
      }),
    );
  });

  it('removes the install when the contents cannot be read again', async () => {
    ipc.listContentInstalls.mockResolvedValue([]);
    vi.spyOn(instanceCache.invalidate, 'content').mockRejectedValue('boom');
    mount();
    await register();

    ipc.events.send({ type: 'started', ...install });
    await waitUntil(() => expect(installs()).toEqual(['first']));
    finish();

    await waitUntil(() => expect(installs()).toEqual([]));
  });
});
