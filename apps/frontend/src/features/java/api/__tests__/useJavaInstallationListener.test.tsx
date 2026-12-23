import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import {
  deferredCalls,
  newQueryClient,
  setupQueryTest,
} from '@/test/queryTest';

const ipc = await vi.hoisted(async () => {
  const { createFakeEvent } = await import('@/test/fakeEvent');

  return {
    events: createFakeEvent<{
      fraction: number | null;
      event: { type: 'java_download'; version: number };
    }>(),
    list: vi.fn<() => Promise<unknown[]>>(),
    getActiveInstallations: vi.fn<() => Promise<number[]>>(),
    install: vi.fn<() => Promise<unknown>>(),
  };
});

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    javaCommands: {
      ...original.javaCommands,
      list: ipc.list,
      getActiveInstallations: ipc.getActiveInstallations,
      install: ipc.install,
    },
    eventsEvents: { progressEventDto: ipc.events.event },
  };
});

import { useInstallJava, useJavaList } from '../javaQueries';
import { useJavaInstallationListener } from '../useJavaInstallationListener';

const listCalls = deferredCalls(ipc.list);
const active = deferredCalls(ipc.getActiveInstallations);
const installs = deferredCalls(ipc.install);
const queryTest = setupQueryTest();
const { expectNothingLeaked } = queryTest;

// The waits below move the fake clock, so a poll costs no real time.
beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

const send = (version: number, fraction: number | null) =>
  ipc.events.send({ fraction, event: { type: 'java_download', version } });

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

const waitForCalls = (command: typeof ipc.list, count: number) =>
  vi.waitFor(() => expect(command).toHaveBeenCalledTimes(count));

/** Past one poll interval of the fake clock. */
const nextPoll = () => vi.advanceTimersByTimeAsync(1000);

const ready = async (versions: number[]) => {
  await listCalls.answer(0, []);
  await active.answer(0, versions);
  ipc.events.register();
};

describe('useJavaInstallationListener', () => {
  it('asks again while an install runs, and reloads the list as each one ends', async () => {
    mount();
    await ready([17, 21]);

    await nextPoll();
    await active.answer(1, [17, 21]);
    expect(ipc.list).toHaveBeenCalledTimes(1);

    await nextPoll();
    await active.answer(2, [17]);
    await waitForCalls(ipc.list, 2);
    await listCalls.answer(1, []);

    await nextPoll();
    await active.answer(3, []);
    await waitForCalls(ipc.list, 3);
    await listCalls.answer(2, []);

    await vi.advanceTimersByTimeAsync(3000);
    expect(ipc.getActiveInstallations).toHaveBeenCalledTimes(4);
    expectNothingLeaked();
  });

  it('asks at once on the first event, and reloads the list once the version is gone', async () => {
    mount();
    await ready([]);

    send(21, 0.1);
    send(21, 0.2);
    expect(ipc.getActiveInstallations).toHaveBeenCalledTimes(2);
    await active.answer(1, [21]);
    await vi.advanceTimersByTimeAsync(0);

    send(21, null);
    expect(ipc.getActiveInstallations).toHaveBeenCalledTimes(3);
    expect(ipc.list).toHaveBeenCalledTimes(1);

    await active.answer(2, []);
    await waitForCalls(ipc.list, 2);
    expectNothingLeaked();
  });

  it('keeps asking when another install of the same version takes over', async () => {
    mount();
    await ready([21]);
    await vi.advanceTimersByTimeAsync(0);

    // The first install is over, and the one waiting for it holds the version now.
    send(21, null);
    await active.answer(1, [21]);
    expect(ipc.list).toHaveBeenCalledTimes(1);

    await nextPoll();
    await active.answer(2, []);
    await waitForCalls(ipc.list, 2);
    expectNothingLeaked();
  });

  it('reloads the list after an install too short to be seen as active', async () => {
    mount();
    await ready([]);

    send(21, null);

    await waitForCalls(ipc.list, 2);
    expect(ipc.getActiveInstallations).toHaveBeenCalledTimes(2);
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

    await waitForCalls(ipc.getActiveInstallations, 2);
    await active.answer(1, []);
    await result;

    expect(ipc.getActiveInstallations).toHaveBeenCalledTimes(2);
  });
});
