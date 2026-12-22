import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import { deferred } from '@/test/deferred';

import { useLaunchStateListener } from '../useLaunchStateListener';

const ipc = await vi.hoisted(async () => {
  const { createFakeEvent } = await import('@/test/fakeEvent');

  return {
    events: createFakeEvent<{ event: string; instanceId: string }>(),
    listLaunching: vi.fn<() => Promise<string[]>>(),
  };
});

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<typeof Ipc>()),
  instanceEvents: { instanceEventDto: ipc.events.event },
  instanceCommands: { listLaunching: ipc.listLaunching },
}));

let dispose: (() => void) | undefined;

const mount = (callback: (id: string, isLaunching: boolean) => void) => {
  dispose = render(() => {
    useLaunchStateListener(callback);

    return <div />;
  }, document.body);
  // The listener starts on flush.
  flush();
};

const send = (event: string, instanceId: string) =>
  ipc.events.send({ event, instanceId });

/** Lets the listener be registered and the list be asked for. */
const register = async () => {
  ipc.events.register();
  await vi.waitFor(() => expect(ipc.listLaunching).toHaveBeenCalled());
};

afterEach(() => {
  dispose?.();
  dispose = undefined;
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
    const list = deferred<string[]>();
    ipc.listLaunching.mockReturnValue(list.promise);
    const callback = vi.fn();
    mount(callback);
    await register();

    send('launch_ended', 'a');
    list.resolve(['a', 'b']);

    await vi.waitFor(() => expect(callback).toHaveBeenCalledWith('b', true));
    expect(callback).not.toHaveBeenCalledWith('a', true);
  });
});
