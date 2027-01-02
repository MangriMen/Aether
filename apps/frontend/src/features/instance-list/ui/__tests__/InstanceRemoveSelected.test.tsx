import { toaster } from '@kobalte/core/toast';
import { createSignal, flush, Show } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as InstanceModule from '@/features/instance';

import {
  RemovalQueueProvider,
  RunningInstancesContext,
  useRemovalQueueContext,
} from '@/features/instance';
import { Toaster } from '@/shared/ui-kit';
import { deferred } from '@/test/deferred';
import { button } from '@/test/dom';
import { setupQueryTest } from '@/test/queryTest';
import { runningInstancesValue } from '@/test/runningInstances';
import { settle } from '@/test/settle';
import { waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({
  list: vi.fn(),
  listBroken: vi.fn(),
  getPinned: vi.fn(),
  listGroups: vi.fn(),
  get: vi.fn(),
  remove: vi.fn(),
  removeBroken: vi.fn(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  instanceCommands: commands,
}));

vi.mock('@solidjs/router', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useNavigate: () => vi.fn(),
}));

vi.mock('@/features/instance', async (importOriginal) => ({
  ...(await importOriginal<typeof InstanceModule>()),
  InstanceActionButton: () => <button data-play='' />,
  InstanceLaunchTextButton: () => <button data-play='' />,
}));

vi.mock('../../lib/useAddInstance', () => ({
  useAddInstance: () => ({ create: vi.fn(), openCatalog: vi.fn() }),
}));

import { ARRANGEMENT_STORAGE_KEY } from '../../model/instanceArrangementStore';
import {
  resetInstanceFilterSession,
  setSearchQuery,
} from '../../model/instanceFilterStore';
import { InstancesPanel } from '../InstancesPanel';

const instance = (id: string, created: string) => ({
  id,
  name: id,
  loader: 'fabric',
  gameVersion: '1.21.4',
  installStage: 'installed',
  created,
  lastPlayed: null,
  timePlayed: '0',
});

// The newest is in the block at the top.
const FIVE = [
  instance('alpha', '2026-05-01'),
  instance('beta', '2026-04-01'),
  instance('gamma', '2026-03-01'),
  instance('delta', '2026-02-01'),
  instance('omega', '2026-01-01'),
];

const DAMAGED = {
  id: 'wreck',
  dir: null,
  origin: 'database',
  reason: { code: 'UNKNOWN_LOADER', payload: { loader: 'x' } },
};

let instances = FIVE;
let damaged = [DAMAGED];

const drop = (id: string) => {
  instances = instances.filter((other) => other.id !== id);
};

const { mount, unmountAll } = setupQueryTest();

beforeEach(() => {
  Element.prototype.scrollIntoView = () => {};
  instances = FIVE;
  damaged = [DAMAGED];
  commands.list.mockImplementation(async () => instances);
  commands.listBroken.mockImplementation(async () => damaged);
  commands.getPinned.mockImplementation(async () => null);
  commands.listGroups.mockImplementation(async () => []);
  commands.get.mockImplementation(async (id: string) => {
    const found = instances.find((other) => other.id === id);

    if (!found) {
      throw { type: 'instance', payload: { code: 'NOT_FOUND' } };
    }

    return found;
  });
  commands.remove.mockImplementation(async (id: string) => drop(id));
  commands.removeBroken.mockImplementation(async () => {
    damaged = [];
  });
});

afterEach(() => {
  // The stack of toasts is one for all the tests.
  toaster.clear();
  flush();
  unmountAll();
  localStorage.clear();
  resetInstanceFilterSession();
  vi.clearAllMocks();
  settle();
});

// In a group the place names the group too.
const card = (container: HTMLElement, id: string) =>
  container.querySelector<HTMLButtonElement>(
    `button[data-select-place^="card:${id}"]`,
  );

const show = async () => {
  const running = runningInstancesValue();
  const state: Record<
    string,
    { isLoading: boolean; isRunning: boolean; isLaunching?: boolean }
  > = {};
  const [isOnPage, setOnPage] = createSignal(true);
  let queue!: ReturnType<typeof useRemovalQueueContext>;

  running[1].get = (id) => state[id];

  const Probe = () => {
    queue = useRemovalQueueContext();

    return null;
  };

  const view = mount(() => (
    <RunningInstancesContext value={running}>
      <RemovalQueueProvider>
        <Probe />
        <Show when={isOnPage()}>
          <InstancesPanel />
        </Show>
        <Toaster />
      </RemovalQueueProvider>
    </RunningInstancesContext>
  ));

  await waitUntil(() => expect(card(view.container, 'beta')).not.toBeNull());

  return {
    ...view,
    state,
    queue,
    setOnPage: (value: boolean) => {
      setOnPage(value);
      flush();
    },
  };
};

const press = (element: Element, init: MouseEventInit = {}) => {
  element.dispatchEvent(
    new MouseEvent('click', { bubbles: true, cancelable: true, ...init }),
  );
  flush();
};

const select = (container: HTMLElement, ...ids: string[]) =>
  ids.forEach((id) => press(card(container, id)!, { ctrlKey: true }));

const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');

const pressDelete = (target: Element) => {
  target.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }),
  );
  flush();
};

const ask = async (container: HTMLElement) => {
  press(button(container, 'Delete…')!);
  await waitUntil(() => expect(dialog()).not.toBeNull());
};

const confirm = (count: number) => press(button(dialog()!, `Delete ${count}`)!);

// Whatever number it names: what is sent is what these tests are about.
const confirmAny = () =>
  press(
    [...dialog()!.querySelectorAll('button')].find((element) =>
      /^Delete \d+$/.test(element.textContent ?? ''),
    )!,
  );

const toasts = () =>
  [...document.querySelectorAll('[data-toast-id]')].map(
    (toast) => toast.textContent,
  );

const pressed = (container: HTMLElement) =>
  [...container.querySelectorAll('[aria-pressed="true"]')].map((element) =>
    element.getAttribute('data-select-place'),
  );

const removed = () => commands.remove.mock.calls.map(([id]) => id);

describe('removal of the selected instances', () => {
  it('should_name_all_and_send_nothing_when_the_question_is_refused', async () => {
    const { container } = await show();

    select(container, 'beta', 'gamma');
    await ask(container);

    expect(dialog()!.textContent).toContain('Delete 2 instances?');
    expect(
      [...dialog()!.querySelectorAll('li')].map((row) => row.textContent),
    ).toEqual(['beta', 'gamma']);

    press(button(dialog()!, 'Cancel')!);

    expect(commands.remove).not.toHaveBeenCalled();
    expect(pressed(container)).toEqual(['card:beta', 'card:gamma']);
  });

  it('should_remove_what_was_asked_about_and_tell_of_it_once', async () => {
    const { container, queue } = await show();

    select(container, 'beta', 'gamma');
    pressDelete(card(container, 'beta')!);
    await waitUntil(() => expect(dialog()).not.toBeNull());
    confirm(2);

    await waitUntil(() => expect(toasts()).toEqual(['Deleted: 2']));
    expect(removed()).toEqual(['beta', 'gamma']);
    expect(queue.isPending('beta')).toBe(false);
    expect(queue.isPending('gamma')).toBe(false);
  });

  it('should_go_on_after_a_failure_and_leave_the_failed_one_selected', async () => {
    const { container } = await show();

    commands.remove.mockImplementation(async (id: string) => {
      if (id === 'gamma') {
        throw new Error('held open');
      }

      drop(id);
    });
    select(container, 'beta', 'gamma', 'delta');
    await ask(container);
    confirm(3);

    await waitUntil(() => expect(toasts()).toHaveLength(1));
    expect(removed()).toEqual(['beta', 'gamma', 'delta']);
    expect(toasts()[0]).toContain('Deleted 2 of 3');
    expect(toasts()[0]).toContain('gamma was not deleted: held open');
    await waitUntil(() => expect(pressed(container)).toEqual(['card:gamma']));
  });

  it('should_leave_nothing_waiting_when_a_removal_fails', async () => {
    const { container, queue } = await show();

    const second = deferred<void>();

    commands.remove
      .mockRejectedValueOnce(new Error('held open'))
      .mockImplementationOnce(async () => {
        await second.promise;
        throw new Error('held open');
      });
    select(container, 'beta', 'gamma');
    await ask(container);
    confirm(2);

    // The failed one is free while the queue goes on.
    await waitUntil(() => expect(removed()).toEqual(['beta', 'gamma']));
    expect(queue.isPending('beta')).toBe(false);
    expect(queue.isPending('gamma')).toBe(true);
    second.resolve();

    await waitUntil(() => expect(toasts()).toHaveLength(1));
    expect(queue.isPending('gamma')).toBe(false);
  });

  it('should_skip_the_one_that_began_to_launch_and_start_no_second_removal', async () => {
    const { container, queue, state } = await show();
    const first = deferred<void>();

    commands.remove.mockImplementationOnce(async (id: string) => {
      await first.promise;
      drop(id);
    });
    select(container, 'beta', 'gamma');
    await ask(container);
    confirm(2);
    await waitUntil(() => expect(commands.remove).toHaveBeenCalled());

    state.gamma = { isLoading: true, isRunning: false, isLaunching: true };
    queue.start([
      {
        isBroken: false,
        id: 'omega',
        name: 'omega',
        created: '2026-01-01',
        isPinned: false,
        isInstalling: false,
      },
    ]);
    first.resolve();

    await waitUntil(() => expect(toasts()).toHaveLength(1));
    expect(removed()).toEqual(['beta']);
    expect(toasts()[0]).toContain('gamma was not deleted: launching');
  });

  it('should_remove_only_what_is_in_sight_when_a_search_hides_a_part', async () => {
    const { container } = await show();

    select(container, 'beta', 'gamma', 'delta');
    setSearchQuery('beta');
    flush();
    await ask(container);
    confirmAny();

    await waitUntil(() => expect(toasts()).toHaveLength(1));
    expect(removed()).toEqual(['beta']);

    setSearchQuery('');
    flush();
    await waitUntil(() =>
      expect(pressed(container)).toEqual(['card:gamma', 'card:delta']),
    );
  });

  it('should_remove_only_what_is_in_sight_when_a_group_is_collapsed', async () => {
    commands.listGroups.mockImplementation(async () => [
      { id: 'one', name: 'One', instanceIds: ['beta'] },
    ]);
    localStorage.setItem(ARRANGEMENT_STORAGE_KEY, '{"grouping":"custom"}');
    const { container } = await show();
    const heading = () =>
      [...container.querySelectorAll('button[aria-expanded]')].find((element) =>
        element.textContent?.includes('One'),
      )!;

    await waitUntil(() => expect(heading()).toBeDefined());
    select(container, 'beta', 'delta');
    press(heading());
    await ask(container);
    confirmAny();

    await waitUntil(() => expect(toasts()).toHaveLength(1));
    expect(removed()).toEqual(['delta']);

    press(heading());
    await waitUntil(() =>
      expect(pressed(container)).toEqual(['card:beta@one']),
    );
  });

  it('should_skip_the_one_that_started_and_the_one_made_anew_after_the_question', async () => {
    const { container, state } = await show();

    select(container, 'beta', 'gamma', 'delta', 'omega');
    await ask(container);
    state.beta = { isLoading: false, isRunning: true };
    instances = instances.map((other) =>
      other.id === 'gamma' ? instance('gamma', '2027-01-01') : other,
    );
    drop('omega');
    confirm(4);

    await waitUntil(() => expect(toasts()).toHaveLength(1));
    expect(removed()).toEqual(['delta']);
    // The one that is gone is not counted, the one made anew is told of.
    expect(toasts()[0]).toContain('Deleted 1 of 3');
    expect(toasts()[0]).toContain('Not deleted: beta, gamma.');
    expect(toasts()[0]).toContain('beta: the game is running');
  });

  it('should_keep_the_focus_in_sight_when_only_the_instance_of_the_block_is_left', async () => {
    const { container } = await show();
    const first = deferred<void>();

    commands.remove.mockImplementationOnce(async (id: string) => {
      await first.promise;
      drop(id);
    });
    damaged = [];
    select(container, 'beta', 'gamma', 'delta', 'omega');
    await ask(container);
    confirm(4);
    await waitUntil(() => expect(button(container, 'Stop')).toBeDefined());
    button(container, 'Stop')!.focus();
    first.resolve();

    await waitUntil(() => expect(toasts()).toEqual(['Deleted: 4']));
    await waitUntil(() => {
      expect(document.activeElement).not.toBe(document.body);
      expect(document.activeElement!.closest('[hidden]')).toBeNull();
    });
  });

  it('should_remove_a_damaged_one_by_its_own_command', async () => {
    const { container } = await show();

    // By hand alone: "Select all" does not take it.
    press(container.querySelector('[data-select-place="broken-card:wreck"]')!, {
      ctrlKey: true,
    });
    await ask(container);
    confirm(1);

    await waitUntil(() => expect(toasts()).toEqual(['Deleted: 1']));
    expect(commands.removeBroken).toHaveBeenCalledWith('wreck');
    expect(commands.remove).not.toHaveBeenCalled();
  });

  it('should_go_on_over_a_change_of_the_page_and_stop_when_asked', async () => {
    const { container, client, queue, setOnPage } = await show();
    const first = deferred<void>();

    commands.remove.mockImplementationOnce(async (id: string) => {
      await first.promise;
      drop(id);
    });
    select(container, 'beta', 'gamma', 'delta');
    await ask(container);
    confirm(3);

    await waitUntil(() =>
      expect(container.textContent).toContain('Deleting 1 of 3'),
    );
    expect(queue.isPending('delta')).toBe(true);

    // The marks stay as they are while it goes on.
    press(card(container, 'gamma')!);
    expect(pressed(container)).toEqual([
      'card:beta',
      'card:gamma',
      'card:delta',
    ]);
    pressDelete(card(container, 'gamma')!);
    expect(dialog()).toBeNull();

    setOnPage(false);
    setOnPage(true);
    await waitUntil(() =>
      expect(container.textContent).toContain('Deleting 1 of 3'),
    );

    // Three are left: too few for a selection, and the progress stays.
    instances = instances.slice(0, 2);
    await client.invalidateQueries();
    await waitUntil(() =>
      expect(container.querySelector('[role="search"]')).toBeNull(),
    );
    press(button(container, 'Stop')!);

    // Those left out wait no more, the one at its turn still does.
    expect(queue.isPending('delta')).toBe(false);
    expect(queue.isPending('beta')).toBe(true);
    first.resolve();

    await waitUntil(() => expect(toasts()).toEqual(['Deleted 1 of 3']));
    expect(removed()).toEqual(['beta']);
    expect(queue.isPending('delta')).toBe(false);
    expect(button(container, 'Stop')).toBeUndefined();
  });
});
