import { createRoot, flush } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import { deferred } from '@/test/deferred';

import type { ProcessEvent } from '../../model/processEvent';

const ipc = await vi.hoisted(async () => {
  const { createFakeEvent } = await import('@/test/fakeEvent');

  return { events: createFakeEvent<object>(), list: vi.fn() };
});

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<typeof Ipc>()),
  processCommands: { list: ipc.list },
  processEvents: { processEventDto: ipc.events.event },
}));
vi.mock('@/shared/log', () => ({ logDebug: vi.fn(), logError: vi.fn() }));

import { useRunningProcessesListener } from '../useRunningProcessesListener';

const snapshotEntry = (
  instanceId: string,
  processId: string,
  adopted = false,
) => ({
  uuid: processId,
  instanceId,
  startTime: '',
  adopted,
});

const send = (
  event: ProcessEvent['event'],
  instanceId: string,
  processId: string,
) => ipc.events.send({ event, instanceId, processId });

const flushed = () => new Promise((r) => setTimeout(r, 0));

describe('useRunningProcessesListener', () => {
  beforeEach(() => {
    ipc.list.mockReset();
  });

  const mount = () => {
    const updates: unknown[] = [];

    createRoot(() => {
      useRunningProcessesListener((u) => updates.push(u));
    });
    // The listener starts on flush.
    flush();

    return updates;
  };

  it('should_report_running_when_an_adopted_event_arrives', async () => {
    ipc.list.mockResolvedValue([]);
    const updates = mount();
    ipc.events.register();
    await flushed();

    send('adopted', 'a', 'p1');

    expect(updates).toEqual([
      { instanceId: 'a', processId: 'p1', isRunning: true, adopted: true },
    ]);
  });

  it('should_report_running_and_adopted_when_the_snapshot_has_an_adopted_game', async () => {
    ipc.list.mockResolvedValue([snapshotEntry('a', 'p1', true)]);
    const updates = mount();
    ipc.events.register();
    await flushed();

    expect(updates).toEqual([
      { instanceId: 'a', processId: 'p1', isRunning: true, adopted: true },
    ]);
  });

  it('should_not_take_the_snapshot_before_the_listener_is_registered', async () => {
    ipc.list.mockResolvedValue([]);
    mount();
    await flushed();

    expect(ipc.list).not.toHaveBeenCalled();

    ipc.events.register();
    await flushed();

    expect(ipc.list).toHaveBeenCalledOnce();
  });

  it('should_report_one_running_entry_when_an_adopted_event_and_the_snapshot_have_the_same_instance', async () => {
    const list = deferred<unknown[]>();
    ipc.list.mockReturnValue(list.promise);
    const updates = mount();
    ipc.events.register();
    await flushed();

    send('adopted', 'a', 'p1');
    list.resolve([snapshotEntry('a', 'p1', true)]);
    await flushed();

    expect(updates).toEqual([
      { instanceId: 'a', processId: 'p1', isRunning: true, adopted: true },
    ]);
  });

  it('should_leave_no_ghost_when_the_game_finished_before_the_snapshot_was_applied', async () => {
    const list = deferred<unknown[]>();
    ipc.list.mockReturnValue(list.promise);
    const updates = mount();
    ipc.events.register();
    await flushed();

    // The snapshot was taken while the game ran, then the game finished.
    send('finished', 'a', 'p1');
    list.resolve([snapshotEntry('a', 'p1')]);
    await flushed();

    expect(updates).toEqual([
      { instanceId: 'a', processId: 'p1', isRunning: false, adopted: false },
    ]);
  });
});
