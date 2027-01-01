import { createRoot, flush } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import { deferred } from '@/test/deferred';

import type { ProgressEvent } from '../../model/progressEvent';

const ipc = await vi.hoisted(async () => {
  const { createFakeEvent } = await import('@/test/fakeEvent');

  return { events: createFakeEvent<ProgressEvent>(), list: vi.fn() };
});

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<typeof Ipc>()),
  eventsCommands: { listProgressBars: ipc.list },
  eventsEvents: { progressEventDto: ipc.events.event },
}));
vi.mock('@/shared/i18n', () => ({
  useTranslation: () => [{ t: (key: string) => key }],
}));
vi.mock('@/shared/log', () => ({ logDebug: vi.fn(), logError: vi.fn() }));

import { useProgressStore } from '../../model/progressStore';
import { useProgressEventsListener } from '../useProgressEventsListener';

const event = (
  id: string,
  status: ProgressEvent['status'],
  mirrorOf: string | null,
): ProgressEvent =>
  ({
    event: { type: 'minecraft_download' },
    progressBarId: id,

    fraction: 0,
    stage: null,
    status,
    parentId: null,
    mirrorOf,
    bytesDone: null,
    bytesTotal: null,
    speed: null,
    cancel: null,
  }) as unknown as ProgressEvent;

const mount = () => {
  createRoot(() => useProgressEventsListener());
  // The listener starts on flush.
  flush();
};

/** Lets the listener be registered and the list be asked for. */
const register = async () => {
  ipc.events.register();
  await vi.waitFor(() => expect(ipc.list).toHaveBeenCalled());
};

const bar = (id: string) => ({
  id,
  progressType: { type: 'minecraft_download' },

  current: 1,
  total: 2,
  stage: null,
  status: { type: 'running' },
  parentId: null,
  mirrorOf: null,
  bytesDone: null,
  bytesTotal: null,
  speed: null,
  cancel: null,
});

describe('useProgressEventsListener', () => {
  beforeEach(() => {
    ipc.list.mockReset().mockResolvedValue([]);
    const [, set] = useProgressStore();
    set((draft) => {
      draft.payloads = {};
    });
  });

  it('should_leave_a_cancelled_mirror_out_when_the_shared_download_is_called_off', async () => {
    const [store] = useProgressStore();
    mount();

    ipc.events.send(event('m', { type: 'running' }, 's'));
    await vi.waitFor(() => expect(store.payloads['m']).toBeDefined());

    ipc.events.send(event('m', { type: 'cancelled' }, 's'));

    await vi.waitFor(() => expect(store.payloads['m']).toBeUndefined());
  });

  it('should_keep_a_cancelled_bar_that_is_no_mirror_when_it_is_called_off', async () => {
    const [store] = useProgressStore();
    mount();

    ipc.events.send(event('b', { type: 'cancelled' }, null));

    await vi.waitFor(() =>
      expect(store.payloads['b']?.status.type).toBe('cancelled'),
    );
  });

  it('should_update_the_event_of_a_running_bar_in_place', async () => {
    const [store] = useProgressStore();
    mount();

    const update = (phase: string, fraction: number): ProgressEvent => ({
      ...event('u', { type: 'running' }, null),
      event: {
        type: 'launcher_update',
        version: '2.0.0',
        currentVersion: '1.0.0',
        phase,
      } as ProgressEvent['event'],
      fraction,
    });

    ipc.events.send(update('downloading', 0.1));
    await vi.waitFor(() => expect(store.payloads['u']).toBeDefined());
    const first = store.payloads['u']!.event;

    ipc.events.send(update('installing', 0.9));
    await vi.waitFor(() =>
      expect(store.payloads['u']!.event).toMatchObject({ phase: 'installing' }),
    );

    expect(store.payloads['u']!.event).toBe(first);
    expect(store.payloads['u']!.fraction).toBeCloseTo(0.9);
  });

  it.each([
    { type: 'done' },
    { type: 'failed', error: 'boom' },
  ] as unknown as ProgressEvent['status'][])(
    'should_write_the_end_$type_into_the_status_of_a_running_bar',
    async (end) => {
      const [store] = useProgressStore();
      mount();

      ipc.events.send(event('r', { type: 'running' }, null));
      await vi.waitFor(() => expect(store.payloads['r']).toBeDefined());
      const status = store.payloads['r']!.status;

      ipc.events.send({ ...event('r', end, null), fraction: 1 });
      await vi.waitFor(() => expect(store.payloads['r']!.status).toEqual(end));

      expect(store.payloads['r']!.status).toBe(status);
      expect(store.payloads['r']!.fraction).toBe(1);
    },
  );

  it('should_apply_a_burst_of_one_bar_in_order', async () => {
    const [store] = useProgressStore();
    mount();

    ipc.events.send(event('q', { type: 'running' }, null));
    ipc.events.send({
      ...event('q', { type: 'running' }, null),
      fraction: 0.5,
    });
    ipc.events.send({ ...event('q', { type: 'done' }, null), fraction: 1 });

    await vi.waitFor(() =>
      expect(store.payloads['q']?.status.type).toBe('done'),
    );
    expect(store.payloads['q']!.fraction).toBe(1);
  });

  it('should_list_the_bars_only_once_the_listener_is_registered', async () => {
    const [store] = useProgressStore();
    const step = { current: 3, total: 12 };
    ipc.list.mockResolvedValue([{ ...bar('s'), step }]);
    mount();
    await new Promise((r) => setTimeout(r, 0));

    expect(ipc.list).not.toHaveBeenCalled();

    await register();

    await vi.waitFor(() =>
      expect(store.payloads['s']?.fraction).toBeCloseTo(0.5),
    );
    expect(store.payloads['s']?.step).toEqual(step);
  });

  it('should_keep_the_end_of_a_bar_when_it_comes_while_the_list_is_loading', async () => {
    const [store] = useProgressStore();
    const list = deferred<unknown[]>();
    ipc.list.mockReturnValue(list.promise);
    mount();
    await register();

    // The list was taken while the bar ran; its end is still queued when the list is applied.
    ipc.events.send(event('e', { type: 'done' }, null));
    list.resolve([bar('e')]);
    await new Promise((r) => setTimeout(r, 0));

    expect(store.payloads['e']).toBeUndefined();

    await vi.waitFor(() =>
      expect(store.payloads['e']?.status.type).toBe('done'),
    );
  });
});
