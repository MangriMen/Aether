import { createRoot, flush } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { deferred } from '@/test/deferred';
import { createFakeEvent } from '@/test/fakeEvent';

import { useSnapshotListener } from '../useSnapshotListener';

const logError = vi.hoisted(() => vi.fn());

vi.mock('@/shared/log', () => ({ logDebug: vi.fn(), logError }));

const settled = () => new Promise((r) => setTimeout(r, 0));

const mount = () => {
  const fake = createFakeEvent<{ key?: string }>();
  const answered = deferred<string[]>();
  const load = vi.fn(() => answered.promise);
  const applied: string[] = [];
  const heard: (string | undefined)[] = [];

  const dispose = createRoot((dispose) => {
    useSnapshotListener(fake.event, {
      onEvent: (e) => {
        heard.push(e.payload.key);
        return e.payload.key;
      },
      load,
      keyOf: (item: string) => item,
      apply: (item) => applied.push(item),
      errorMessage: 'no snapshot',
    });
    return dispose;
  });
  flush();

  return {
    load,
    applied,
    heard,
    dispose,
    register: async () => {
      fake.register();
      await settled();
    },
    failListening: async () => {
      fake.fail(new Error('no ipc'));
      await settled();
    },
    answer: async (items: string[]) => {
      answered.resolve(items);
      await settled();
    },
    refuse: async (error: Error) => {
      answered.reject(error);
      await settled();
    },
    send: (key?: string) => fake.send({ key }),
  };
};

describe('useSnapshotListener', () => {
  beforeEach(() => {
    logError.mockReset();
  });

  it('should_not_load_when_the_listener_is_not_registered_yet', async () => {
    const listener = mount();
    await settled();

    expect(listener.load).not.toHaveBeenCalled();

    await listener.register();

    expect(listener.load).toHaveBeenCalledOnce();
  });

  it('should_load_when_listening_failed', async () => {
    const listener = mount();

    await listener.failListening();
    await listener.answer(['a']);

    expect(listener.applied).toEqual(['a']);
  });

  it('should_leave_an_item_out_when_an_event_told_of_it_during_the_load', async () => {
    const listener = mount();
    await listener.register();

    listener.send('a');
    listener.send(undefined);
    await listener.answer(['a', 'b']);

    expect(listener.applied).toEqual(['b']);
  });

  it('should_keep_hearing_events_when_the_snapshot_is_applied', async () => {
    const listener = mount();
    await listener.register();
    await listener.answer(['a']);

    listener.send('a');

    expect(listener.heard).toEqual(['a']);
  });

  it('should_log_the_failure_when_the_load_fails', async () => {
    const listener = mount();
    await listener.register();
    const error = new Error('no list');

    await listener.refuse(error);

    expect(logError).toHaveBeenCalledWith('no snapshot', error);
  });

  it('should_not_load_when_disposed_before_the_listener_is_registered', async () => {
    const listener = mount();

    listener.dispose();
    await listener.register();

    expect(listener.load).not.toHaveBeenCalled();
  });

  it('should_apply_nothing_when_disposed_during_the_load', async () => {
    const listener = mount();
    await listener.register();

    listener.dispose();
    await listener.answer(['a']);

    expect(listener.applied).toEqual([]);
  });
});
