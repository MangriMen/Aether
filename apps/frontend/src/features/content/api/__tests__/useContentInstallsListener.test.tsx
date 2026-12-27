import { render } from '@solidjs/web';
import { QueryClient, QueryClientProvider } from '@tanstack/solid-query';
import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type {
  ContentInstallDto,
  ContentInstallEventKindDto,
} from '@/platform/bindings/instance';
import type * as Ipc from '@/platform/ipc';
import type * as Log from '@/shared/log';

import { instanceCache } from '@/features/instance';
import { deferred } from '@/test/deferred';
import { waitUntil } from '@/test/waitUntil';

import { useContentInstallStore } from '../../model/contentInstallStore';
import { useContentInstallsListener } from '../useContentInstallsListener';

const ipc = await vi.hoisted(async () => {
  const { createFakeEvent } = await import('@/test/fakeEvent');

  return {
    events: createFakeEvent<ContentInstallEventKindDto>(),
    listContentInstalls: vi.fn<() => Promise<ContentInstallDto[]>>(),
  };
});

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<typeof Ipc>()),
  instanceEvents: { contentInstallEventDto: ipc.events.event },
  instanceCommands: { listContentInstalls: ipc.listContentInstalls },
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

let dispose: (() => void) | undefined;

const mount = () => {
  dispose = render(() => {
    const Listener = () => {
      useContentInstallsListener();

      return <div />;
    };

    return (
      <QueryClientProvider client={new QueryClient()}>
        <Listener />
      </QueryClientProvider>
    );
  }, document.body);
  // The listener starts on flush.
  flush();
};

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
    type: 'finished',
    installId: 'first',
    instanceId: 'instance',
  });

beforeEach(() => {
  const [, setStore] = useContentInstallStore();
  setStore((store) => {
    store.installs = {};
  });
  flush();
});

afterEach(() => {
  dispose?.();
  dispose = undefined;
  ipc.listContentInstalls.mockReset();
  vi.restoreAllMocks();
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
