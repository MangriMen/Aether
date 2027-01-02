import { flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type * as AccountModule from '@/features/account';

import { setupQueryTest } from '@/test/queryTest';
import { runningInstancesValue } from '@/test/runningInstances';
import { settle } from '@/test/settle';

const commands = vi.hoisted(() => ({
  remove: vi.fn(),
  removeBroken: vi.fn(),
}));
const requireAccount = vi.hoisted(() => vi.fn());

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  instanceCommands: commands,
}));

vi.mock('@/features/account', async (importOriginal) => ({
  ...(await importOriginal<typeof AccountModule>()),
  useRequireAccount: () => requireAccount,
}));

import type { BrokenInstance } from '../../model/brokenInstance';
import type { Instance } from '../../model/instance';

import { RemovalQueueContext } from '../../model/removalQueueContext';
import { RunningInstancesContext } from '../../model/runningInstancesContext';
import { useBrokenInstanceActions } from '../useBrokenInstanceActions';
import { useInstanceActions } from '../useInstanceActions';
import { useLaunchControl } from '../useLaunchControl';

const INSTANCE = {
  id: 'alpha',
  name: 'alpha',
  installStage: 'installed',
} as Instance;

const { mount, unmountAll } = setupQueryTest();

afterEach(() => {
  unmountAll();
  vi.clearAllMocks();
  settle();
});

/** The hooks of one instance that waits in a removal of several. */
const show = () => {
  let hooks!: {
    actions: ReturnType<typeof useInstanceActions>;
    control: ReturnType<typeof useLaunchControl>;
    broken: ReturnType<typeof useBrokenInstanceActions>;
  };

  const Probe = () => {
    hooks = {
      actions: useInstanceActions(),
      control: useLaunchControl(() => INSTANCE),
      broken: useBrokenInstanceActions(
        () => ({ id: 'alpha' }) as BrokenInstance,
      ),
    };

    return null;
  };

  mount(() => (
    <RunningInstancesContext value={runningInstancesValue()}>
      <RemovalQueueContext
        value={{
          progress: () => undefined,
          isPending: (id) => id === 'alpha',
          start: () => {},
          stop: () => {},
          onEnd: () => () => {},
        }}
      >
        <Probe />
      </RemovalQueueContext>
    </RunningInstancesContext>
  ));
  flush();

  return hooks;
};

describe('an instance that waits in a removal of several', () => {
  it('should_not_be_launched_when_it_waits', async () => {
    const { actions, control } = show();

    await actions.launch(INSTANCE, () => undefined);

    expect(requireAccount).not.toHaveBeenCalled();
    expect(control.control()).toBe('blocked');
  });

  it('should_not_be_removed_on_its_own_when_it_waits', async () => {
    const { actions } = show();

    expect(actions.removalBlock(INSTANCE)).toBe('removing');

    await actions.remove(INSTANCE);

    expect(commands.remove).not.toHaveBeenCalled();
  });

  it('should_not_be_removed_as_a_damaged_one_when_it_waits', async () => {
    const { broken } = show();

    await broken.remove();

    expect(commands.removeBroken).not.toHaveBeenCalled();
  });
});
