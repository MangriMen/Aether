import { createRoot, flush } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import type { ProgressEvent } from '../../model/progressEvent';

type Delivered = { payload: ProgressEvent & { seq: number } };

const ipc = vi.hoisted(() => ({
  handler: undefined as ((e: Delivered) => void) | undefined,
  registered: undefined as (() => void) | undefined,
  list: vi.fn(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<typeof Ipc>()),
  eventsCommands: { listProgressBars: ipc.list },
  eventsEvents: {
    progressEventDto: {
      listen: (handler: (e: Delivered) => void) => {
        ipc.handler = handler;

        return new Promise((resolve) => {
          ipc.registered = () => resolve(() => {});
        });
      },
    },
  },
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
    message: '',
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

// The backend numbers its events; one that does not follow the last is dropped.
let seq = 0;

const send = (payload: ProgressEvent) =>
  ipc.handler?.({ payload: { ...payload, seq: ++seq } });

const mount = () => {
  createRoot(() => useProgressEventsListener());
  // The listener starts on flush.
  flush();
};

/** Lets the listener be registered and the list be asked for. */
const register = async () => {
  ipc.registered?.();
  await vi.waitFor(() => expect(ipc.list).toHaveBeenCalled());
};

const bar = (id: string) => ({
  id,
  progressType: { type: 'minecraft_download' },
  message: '',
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
    ipc.handler = undefined;
    ipc.registered = undefined;
    const [, set] = useProgressStore();
    set((draft) => {
      draft.payloads = {};
    });
  });

  it('should_leave_a_cancelled_mirror_out_when_the_shared_download_is_called_off', async () => {
    const [store] = useProgressStore();
    mount();

    send(event('m', { type: 'running' }, 's'));
    await vi.waitFor(() => expect(store.payloads['m']).toBeDefined());

    send(event('m', { type: 'cancelled' }, 's'));

    await vi.waitFor(() => expect(store.payloads['m']).toBeUndefined());
  });

  it('should_keep_a_cancelled_bar_that_is_no_mirror_when_it_is_called_off', async () => {
    const [store] = useProgressStore();
    mount();

    send(event('b', { type: 'cancelled' }, null));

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

    send(update('downloading', 0.1));
    await vi.waitFor(() => expect(store.payloads['u']).toBeDefined());
    const first = store.payloads['u']!.event;

    send(update('installing', 0.9));
    await vi.waitFor(() =>
      expect(store.payloads['u']!.event).toMatchObject({ phase: 'installing' }),
    );

    expect(store.payloads['u']!.event).toBe(first);
    expect(store.payloads['u']!.fraction).toBeCloseTo(0.9);
  });

  it('should_list_the_bars_only_once_the_listener_is_registered', async () => {
    const [store] = useProgressStore();
    ipc.list.mockResolvedValue([bar('s')]);
    mount();
    await new Promise((r) => setTimeout(r, 0));

    expect(ipc.list).not.toHaveBeenCalled();

    await register();

    await vi.waitFor(() =>
      expect(store.payloads['s']?.fraction).toBeCloseTo(0.5),
    );
  });

  it('should_keep_the_end_of_a_bar_when_it_comes_while_the_list_is_loading', async () => {
    const [store] = useProgressStore();
    let answer: (bars: unknown[]) => void = () => {};
    ipc.list.mockReturnValue(
      new Promise((r) => {
        answer = r;
      }),
    );
    mount();
    await register();

    // The list was taken while the bar ran; its end is still queued when the list is applied.
    send(event('e', { type: 'done' }, null));
    answer([bar('e')]);
    await new Promise((r) => setTimeout(r, 0));

    expect(store.payloads['e']).toBeUndefined();

    await vi.waitFor(() =>
      expect(store.payloads['e']?.status.type).toBe('done'),
    );
  });
});
