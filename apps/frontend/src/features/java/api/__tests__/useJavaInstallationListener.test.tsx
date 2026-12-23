import type { EventCallback } from '@tauri-apps/api/event';

import { describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import {
  deferredCalls,
  newQueryClient,
  setupQueryTest,
} from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

type ProgressEvent = {
  seq: number;
  fraction: number | null;
  event: { type: 'java_download'; version: number };
};

const { list, getActiveInstallations, install, listener } = vi.hoisted(() => ({
  list: vi.fn<() => Promise<unknown[]>>(),
  getActiveInstallations: vi.fn<() => Promise<number[]>>(),
  install: vi.fn<() => Promise<unknown>>(),
  listener: { send: undefined as EventCallback<unknown> | undefined },
}));

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    javaCommands: {
      ...original.javaCommands,
      list,
      getActiveInstallations,
      install,
    },
    eventsEvents: {
      progressEventDto: {
        listen: (callback: EventCallback<unknown>) => {
          listener.send = callback;

          return Promise.resolve(() => {});
        },
      },
    },
  };
});

import { useInstallJava, useJavaList } from '../javaQueries';
import { useJavaInstallationListener } from '../useJavaInstallationListener';

const listCalls = deferredCalls(list);
const active = deferredCalls(getActiveInstallations);
const installs = deferredCalls(install);
const queryTest = setupQueryTest();
const { expectNothingLeaked } = queryTest;

let seq = 0;

const send = (version: number, fraction: number | null) => {
  const payload: ProgressEvent = {
    seq: ++seq,
    fraction,
    event: { type: 'java_download', version },
  };

  listener.send!({ event: 'progress', id: seq, payload });
};

const mount = () => {
  let installJava: ReturnType<typeof useInstallJava>;

  const View = () => {
    useJavaInstallationListener();
    installJava = useInstallJava();
    // Observed, so an invalidation asks again; not read, so nothing suspends.
    useJavaList();

    return null;
  };

  queryTest.mount(() => <View />, newQueryClient({ staleTime: Infinity }));

  return { install: () => installJava.mutate({ version: 21, force: true }) };
};

/** Past one poll interval. */
const NEXT_POLL = { timeout: 2000 };

const waitForCalls = (command: typeof list, count: number) =>
  vi.waitFor(() => expect(command).toHaveBeenCalledTimes(count), NEXT_POLL);

const ready = async (versions: number[]) => {
  await listCalls.answer(0, []);
  await active.answer(0, versions);
  await waitUntil(() => expect(listener.send).toBeDefined());
};

describe('useJavaInstallationListener', () => {
  it('asks again while an install runs, and reloads the list as each one ends', async () => {
    mount();
    await ready([17, 21]);

    await waitForCalls(getActiveInstallations, 2);
    await active.answer(1, [17, 21]);
    expect(list).toHaveBeenCalledTimes(1);

    await waitForCalls(getActiveInstallations, 3);
    await active.answer(2, [17]);
    await waitForCalls(list, 2);
    await listCalls.answer(1, []);

    await waitForCalls(getActiveInstallations, 4);
    await active.answer(3, []);
    await waitForCalls(list, 3);
    await listCalls.answer(2, []);

    await new Promise((resolve) => setTimeout(resolve, 1500));
    expect(getActiveInstallations).toHaveBeenCalledTimes(4);
    expectNothingLeaked();
  });

  it('asks at once on the first and the last event of an install', async () => {
    mount();
    await ready([]);

    send(21, 0.1);
    await active.answer(1, [21]);
    send(21, null);

    await waitForCalls(list, 2);
    await waitForCalls(getActiveInstallations, 3);
    expect(list).toHaveBeenCalledTimes(2);
    expectNothingLeaked();
  });

  it.each([
    ['fails', new Error('failed')],
    ['is cancelled', { type: 'cancelled' }],
  ])('asks what is active when an install %s', async (_, error) => {
    const view = mount();
    await ready([]);

    const result = view.install().catch(() => {});
    await installs.fail(0, error);

    await waitForCalls(getActiveInstallations, 2);
    await active.answer(1, []);
    await result;

    expect(getActiveInstallations).toHaveBeenCalledTimes(2);
  });
});
