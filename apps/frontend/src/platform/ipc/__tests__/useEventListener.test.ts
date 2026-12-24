import type { Event, EventCallback, UnlistenFn } from '@tauri-apps/api/event';

import { createRoot, flush } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import { logError } from '@/shared/log';

import { useEventListener, useReadyEventListener } from '../useEventListener';

const writeLog = vi.hoisted(() =>
  vi.fn<(message: string) => Promise<void>>(() => Promise.resolve()),
);

vi.mock('@tauri-apps/plugin-log', () => ({ error: writeLog }));

type Payload = { seq: number };

const createEvent = () => {
  const unlisten = vi.fn<UnlistenFn>();
  let resolve: (fn: UnlistenFn) => void = () => {};
  let deliver: EventCallback<Payload> = () => {};
  const listen = vi.fn(
    (callback: EventCallback<Payload>) =>
      new Promise<UnlistenFn>((r) => {
        deliver = callback;
        resolve = r;
      }),
  );

  return {
    event: { listen },
    unlisten,
    resolve: () => resolve(unlisten),
    send: (seq: number) =>
      deliver({ event: 'test', id: seq, payload: { seq } } as Event<Payload>),
  };
};

describe('useEventListener', () => {
  it('removes the listener on cleanup', async () => {
    const { event, unlisten, resolve } = createEvent();
    const dispose = createRoot((dispose) => {
      useEventListener(event, () => {});
      return dispose;
    });
    flush();

    expect(event.listen).toHaveBeenCalledOnce();
    resolve();
    await Promise.resolve();
    dispose();

    expect(unlisten).toHaveBeenCalledOnce();
  });

  it('removes the listener when cleanup comes before listen resolves', async () => {
    const { event, unlisten, resolve } = createEvent();
    const dispose = createRoot((dispose) => {
      useEventListener(event, () => {});
      return dispose;
    });
    // The listener starts on flush; a dispose before that never listens at all.
    flush();

    dispose();
    expect(unlisten).not.toHaveBeenCalled();
    resolve();
    await Promise.resolve();

    expect(unlisten).toHaveBeenCalledOnce();
  });

  it('does not leave a rejected listen unhandled', async () => {
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    const event = { listen: vi.fn(() => Promise.reject(new Error('no ipc'))) };

    createRoot(() => {
      useEventListener(event, () => {});
    });
    flush();
    await new Promise((r) => setTimeout(r, 0));
    process.off('unhandledRejection', unhandled);

    expect(unhandled).not.toHaveBeenCalled();
  });

  it('drops an event it has heard already, and one that came before the last', () => {
    const { event, send } = createEvent();
    const heard: number[] = [];
    createRoot(() => {
      useEventListener(event, (e) => heard.push(e.payload.seq));
    });
    flush();

    // Numbers may skip: other events of the backend have their own.
    for (const seq of [1, 2, 5, 3, 5, 6, 2]) {
      send(seq);
    }

    expect(heard).toEqual([1, 2, 5, 6]);
  });

  it('logs a flood of repeats once and leaves the log open to other errors', () => {
    // Past the windows of what the tests above have logged.
    vi.useFakeTimers({ now: Date.now() + 120_000 });
    const { event, send } = createEvent();
    createRoot(() => {
      useEventListener(event, () => {});
    });
    flush();
    send(100);
    writeLog.mockClear();

    for (let seq = 1; seq <= 30; seq++) {
      send(seq);
    }

    logError('something else');
    vi.useRealTimers();

    expect(writeLog.mock.calls).toEqual([
      ['[EVENT] dropped an event heard already or out of order test'],
      ['something else'],
    ]);
  });

  it('drops an event that comes after cleanup', () => {
    const { event, send } = createEvent();
    const heard: number[] = [];
    const dispose = createRoot((dispose) => {
      useEventListener(event, (e) => heard.push(e.payload.seq));
      return dispose;
    });
    flush();

    dispose();
    send(1);

    expect(heard).toEqual([]);
  });

  it('keeps the count of each listener to itself', () => {
    const first = createEvent();
    const heardFirst: number[] = [];
    createRoot(() => {
      useEventListener(first.event, (e) => heardFirst.push(e.payload.seq));
    });
    flush();
    first.send(7);

    // A listener that comes later hears what follows, not what it missed.
    const second = createEvent();
    const heardSecond: number[] = [];
    createRoot(() => {
      useEventListener(second.event, (e) => heardSecond.push(e.payload.seq));
    });
    flush();
    second.send(3);
    second.send(8);

    expect(heardFirst).toEqual([7]);
    expect(heardSecond).toEqual([3, 8]);
  });
});

describe('useEventListener readiness', () => {
  it('settles once the listener is registered, not before', async () => {
    const { event, resolve } = createEvent();
    let ready: Promise<boolean> | undefined;
    let settled = false;

    createRoot(() => {
      ready = useReadyEventListener(event, () => {});
    });
    flush();
    void ready?.then(() => {
      settled = true;
    });
    await Promise.resolve();

    expect(settled).toBe(false);

    resolve();
    await expect(ready).resolves.toBe(true);

    expect(settled).toBe(true);
  });

  it('resolves false when the owner is disposed before the listener is registered', async () => {
    const { event, unlisten, resolve } = createEvent();
    let ready: Promise<boolean> | undefined;
    const dispose = createRoot((dispose) => {
      ready = useReadyEventListener(event, () => {});
      return dispose;
    });
    flush();

    dispose();
    resolve();

    await expect(ready).resolves.toBe(false);
    expect(unlisten).toHaveBeenCalledOnce();
  });

  it('resolves false when listening failed', async () => {
    const event = { listen: vi.fn(() => Promise.reject(new Error('no ipc'))) };
    let ready: Promise<boolean> | undefined;

    createRoot(() => {
      ready = useReadyEventListener(event, () => {});
    });
    flush();

    await expect(ready).resolves.toBe(false);
  });
});
