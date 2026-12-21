import { createRoot } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ProgressEvent } from '../../model/progressEvent';

const ipc = vi.hoisted(() => ({
  deliver: undefined as ((e: { payload: ProgressEvent }) => void) | undefined,
}));

vi.mock('@/platform/ipc', () => ({
  eventsCommands: { listProgressBars: vi.fn().mockResolvedValue([]) },
  eventsEvents: { progressEventDto: {} },
  useEventListener: (
    _: unknown,
    cb: (e: { payload: ProgressEvent }) => void,
  ) => {
    ipc.deliver = cb;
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

describe('useProgressEventsListener', () => {
  beforeEach(() => {
    const [, set] = useProgressStore();
    set((draft) => {
      draft.payloads = {};
    });
  });

  it('should_leave_a_cancelled_mirror_out_when_the_shared_download_is_called_off', async () => {
    const [store] = useProgressStore();
    createRoot(() => useProgressEventsListener());

    ipc.deliver?.({ payload: event('m', { type: 'running' }, 's') });
    await vi.waitFor(() => expect(store.payloads['m']).toBeDefined());

    ipc.deliver?.({ payload: event('m', { type: 'cancelled' }, 's') });

    await vi.waitFor(() => expect(store.payloads['m']).toBeUndefined());
  });

  it('should_keep_a_cancelled_bar_that_is_no_mirror_when_it_is_called_off', async () => {
    const [store] = useProgressStore();
    createRoot(() => useProgressEventsListener());

    ipc.deliver?.({ payload: event('b', { type: 'cancelled' }, null) });

    await vi.waitFor(() =>
      expect(store.payloads['b']?.status.type).toBe('cancelled'),
    );
  });

  it('should_update_the_event_of_a_running_bar_in_place', async () => {
    const [store] = useProgressStore();
    createRoot(() => useProgressEventsListener());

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

    ipc.deliver?.({ payload: update('downloading', 0.1) });
    await vi.waitFor(() => expect(store.payloads['u']).toBeDefined());
    const first = store.payloads['u']!.event;

    ipc.deliver?.({ payload: update('installing', 0.9) });
    await vi.waitFor(() =>
      expect(store.payloads['u']!.event).toMatchObject({ phase: 'installing' }),
    );

    expect(store.payloads['u']!.event).toBe(first);
    expect(store.payloads['u']!.fraction).toBeCloseTo(0.9);
  });
});
