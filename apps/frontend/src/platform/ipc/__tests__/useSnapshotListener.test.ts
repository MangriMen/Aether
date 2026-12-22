import type { Event, EventCallback, UnlistenFn } from '@tauri-apps/api/event';

import { createRoot, flush } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useSnapshotListener } from '../useSnapshotListener';

const logError = vi.hoisted(() => vi.fn());

vi.mock('@/shared/log', () => ({ logError }));

type Payload = { seq: number; key?: string };

const settled = () => new Promise((r) => setTimeout(r, 0));

const mount = () => {
  let register: () => void = () => {};
  let fail: (error: Error) => void = () => {};
  let deliver: EventCallback<Payload> = () => {};
  let answer: (items: string[]) => void = () => {};
  let refuse: (error: Error) => void = () => {};
  let seq = 0;

  const event = {
    listen: (callback: EventCallback<Payload>) =>
      new Promise<UnlistenFn>((resolve, reject) => {
        deliver = callback;
        register = () => resolve(() => {});
        fail = reject;
      }),
  };
  const load = vi.fn(
    () =>
      new Promise<string[]>((resolve, reject) => {
        answer = resolve;
        refuse = reject;
      }),
  );
  const applied: string[] = [];
  const heard: (string | undefined)[] = [];

  const dispose = createRoot((dispose) => {
    useSnapshotListener(event, {
      onEvent: (e: Event<Payload>) => {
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
      register();
      await settled();
    },
    failListening: async () => {
      fail(new Error('no ipc'));
      await settled();
    },
    answer: async (items: string[]) => {
      answer(items);
      await settled();
    },
    refuse: async (error: Error) => {
      refuse(error);
      await settled();
    },
    send: (key?: string) => {
      seq += 1;
      deliver({ event: 'test', id: seq, payload: { seq, key } });
    },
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
