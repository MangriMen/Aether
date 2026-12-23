import { describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import {
  deferredCalls,
  newQueryClient,
  setupQueryTest,
} from '@/test/queryTest';

const ipc = await vi.hoisted(async () => {
  const { createFakeEvent } = await import('@/test/fakeEvent');

  return {
    events: createFakeEvent<{ type: 'installations_changed' }>(),
    list: vi.fn<() => Promise<unknown[]>>(),
    getActiveInstallations: vi.fn<() => Promise<number[]>>(),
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
    },
    javaEvents: { javaEventDto: ipc.events.event },
  };
});

import { useActiveJavaInstallations, useJavaList } from '../javaQueries';
import { useJavaEventsListener } from '../useJavaEventsListener';

const listCalls = deferredCalls(ipc.list);
const active = deferredCalls(ipc.getActiveInstallations);
const queryTest = setupQueryTest();
const { expectNothingLeaked } = queryTest;

const mount = () => {
  const View = () => {
    useJavaEventsListener();
    // Observed, so an invalidation asks again; not read, so nothing suspends.
    useJavaList();
    useActiveJavaInstallations();

    return null;
  };

  queryTest.mount(() => <View />, newQueryClient({ staleTime: Infinity }));
};

const waitForCalls = (count: number) =>
  vi.waitFor(() => {
    expect(ipc.list).toHaveBeenCalledTimes(count);
    expect(ipc.getActiveInstallations).toHaveBeenCalledTimes(count);
  });

const answer = async (call: number) => {
  await listCalls.answer(call, []);
  await active.answer(call, []);
};

describe('useJavaEventsListener', () => {
  it('reads once more after a first load that was in flight', async () => {
    mount();
    await waitForCalls(1);

    ipc.events.send({ type: 'installations_changed' });
    await answer(0);

    await waitForCalls(2);
    await answer(1);
    expect(ipc.getActiveInstallations).toHaveBeenCalledTimes(2);
    expectNothingLeaked();
  });

  it('reads again once it listens, and on each event after', async () => {
    mount();
    await answer(0);

    ipc.events.register();
    await waitForCalls(2);
    await answer(1);

    ipc.events.send({ type: 'installations_changed' });
    await waitForCalls(3);
    await answer(2);
    expect(ipc.getActiveInstallations).toHaveBeenCalledTimes(3);
    expectNothingLeaked();
  });
});
