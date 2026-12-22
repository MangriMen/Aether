import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import { useLaunchStateListener } from '../useLaunchStateListener';

type InstanceEvent = {
  payload: { seq: number; event: string; instanceId: string };
};

const ipc = vi.hoisted(() => ({
  handler: undefined as ((e: InstanceEvent) => void) | undefined,
  registered: undefined as (() => void) | undefined,
  listLaunching: vi.fn<() => Promise<string[]>>(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<typeof Ipc>()),
  instanceEvents: {
    instanceEventDto: {
      listen: (handler: (e: InstanceEvent) => void) => {
        ipc.handler = handler;

        return new Promise((resolve) => {
          ipc.registered = () => resolve(() => {});
        });
      },
    },
  },
  instanceCommands: { listLaunching: ipc.listLaunching },
}));

let dispose: (() => void) | undefined;
let seq = 0;

const mount = (callback: (id: string, isLaunching: boolean) => void) => {
  dispose = render(() => {
    useLaunchStateListener(callback);

    return <div />;
  }, document.body);
  // The listener starts on flush.
  flush();
};

const send = (event: string, instanceId: string) =>
  ipc.handler?.({ payload: { seq: ++seq, event, instanceId } });

/** Lets the listener be registered and the list be asked for. */
const register = async () => {
  ipc.registered?.();
  await vi.waitFor(() => expect(ipc.listLaunching).toHaveBeenCalled());
};

afterEach(() => {
  dispose?.();
  dispose = undefined;
  ipc.handler = undefined;
  ipc.registered = undefined;
  ipc.listLaunching.mockReset();
});

describe('useLaunchStateListener', () => {
  it('reports the launches that began before the page was opened', async () => {
    ipc.listLaunching.mockResolvedValue(['a', 'b']);
    const callback = vi.fn();

    mount(callback);
    await register();

    await vi.waitFor(() => expect(callback).toHaveBeenCalledTimes(2));
    expect(callback).toHaveBeenCalledWith('a', true);
    expect(callback).toHaveBeenCalledWith('b', true);
  });

  it('does not ask for the launches before the listener is registered', async () => {
    ipc.listLaunching.mockResolvedValue([]);
    mount(vi.fn());
    await new Promise((r) => setTimeout(r, 0));

    expect(ipc.listLaunching).not.toHaveBeenCalled();

    await register();
  });

  it('reports the start and the end of a launch from events, and nothing else', () => {
    ipc.listLaunching.mockResolvedValue([]);
    const callback = vi.fn();
    mount(callback);

    send('edited', 'a');
    send('launch_started', 'a');
    send('launch_ended', 'a');

    expect(callback.mock.calls).toEqual([
      ['a', true],
      ['a', false],
    ]);
  });

  it('does not bring back a launch that ended while the list was loading', async () => {
    let resolve: ((ids: string[]) => void) | undefined;
    ipc.listLaunching.mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    const callback = vi.fn();
    mount(callback);
    await register();

    send('launch_ended', 'a');
    resolve?.(['a', 'b']);

    await vi.waitFor(() => expect(callback).toHaveBeenCalledWith('b', true));
    expect(callback).not.toHaveBeenCalledWith('a', true);
  });
});
