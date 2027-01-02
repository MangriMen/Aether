import { createRouter, memoryHistory } from '@solidjs/router';
import { QueryClient, QueryClientProvider } from '@tanstack/solid-query';
import { createSignal, flush } from 'solid-js';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import type { Instance, InstanceCardView } from '@/features/instance';

import { Toaster } from '@/shared/ui-kit';
import { deferred } from '@/test/deferred';
import { isBlocked } from '@/test/dom';
import { renderWithLanguage } from '@/test/renderWithLanguage';
import { letMutationsRun, waitUntil } from '@/test/waitUntil';

// The card with its real actions and running instances, over the backend commands they send
// and the events they hear.
const commands = vi.hoisted(() => ({
  launch: vi.fn(),
  stop: vi.fn(),
  remove: vi.fn(),
  list: vi.fn(),
  listLaunching: vi.fn(),
}));

const backend = vi.hoisted(() => ({
  listProcesses: vi.fn(),
  process: undefined as ((update: unknown) => void) | undefined,
  instance: undefined as ((event: unknown) => void) | undefined,
}));

vi.mock('@/platform/ipc', () => ({
  // Play asks for the accounts first.
  authCommands: { listAccounts: async () => [{ id: 'player' }] },
  instanceCommands: commands,
  instanceEvents: {},
  applicationCommands: {},
  pluginsCommands: {},
  importersCommands: {},
  useSnapshotListener: (
    _event: unknown,
    options: { onEvent: (event: unknown) => void },
  ) => {
    backend.instance = options.onEvent;
  },
}));

vi.mock('@/features/process', () => ({
  listRunningProcesses: backend.listProcesses,
  useRunningProcessesListener: (callback: (update: unknown) => void) => {
    backend.process = callback;
  },
}));

import { RunningInstancesProvider } from '@/features/instance';

import { InstanceControlledCard } from '../InstanceControlledCard';

const INSTANCE = {
  id: 'a',
  name: 'Sky pack',
  installStage: 'installed',
} as Instance;

const mount = (
  getView: () => InstanceCardView = () => 'grid',
  instance: Instance = INSTANCE,
) => {
  const Card = () => (
    <QueryClientProvider client={new QueryClient()}>
      <RunningInstancesProvider>
        <InstanceControlledCard
          instance={instance}
          view={getView()}
          place='card'
        />
        <Toaster />
      </RunningInstancesProvider>
    </QueryClientProvider>
  );
  const Router = createRouter({
    history: memoryHistory('/'),
    routes: [{ path: '*', component: Card }],
  });

  renderWithLanguage(() => <Router />);
};

const nameOf = (element: Element) =>
  element.getAttribute('aria-label') ?? element.textContent.trim();

const named = (selector: string, name: string) =>
  [...document.querySelectorAll<HTMLElement>(selector)].find(
    (element) => nameOf(element) === name,
  );

const toastStop = () => named('[role="status"] button', 'Stop');

const openMenu = async () => {
  [...document.querySelectorAll('button')]
    .find((button) => button.textContent.includes(INSTANCE.name))!
    .dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true }),
    );
  await waitUntil(() =>
    expect(named('[role=menuitem]', 'Remove')).toBeDefined(),
  );
};

const chooseInMenu = async (item: string) => {
  await openMenu();
  named('[role=menuitem]', item)!.dispatchEvent(
    new MouseEvent('pointerup', { bubbles: true, button: 0 }),
  );
  flush();
};

const chooseRemove = () => chooseInMenu('Remove');

const confirmation = () => document.querySelector('[role="dialog"]');

const askToRemove = async () => {
  await chooseRemove();
  await waitUntil(() => expect(confirmation()).not.toBeNull());
};

const confirmRemoval = () => {
  named('[role="dialog"] button', 'Remove')!.click();
  flush();
};

const tellProcess = (isRunning: boolean) => {
  backend.process!({ instanceId: 'a', processId: 'p', isRunning });
  flush();
};

const startGame = () => tellProcess(true);

const startLaunch = () => {
  backend.instance!({
    payload: { event: 'launch_started', instanceId: 'a' },
  });
  flush();
};

beforeEach(() => {
  commands.launch.mockReset().mockResolvedValue(undefined);
  commands.stop.mockReset().mockResolvedValue(undefined);
  commands.remove.mockReset().mockResolvedValue(undefined);
  commands.list.mockReset().mockResolvedValue([INSTANCE]);
  backend.listProcesses.mockReset().mockResolvedValue([]);

  return () => {
    // The toaster is one for the whole file.
    document
      .querySelectorAll<HTMLButtonElement>('[role="status"] button')
      .forEach((button) => {
        if (nameOf(button) === 'Close') {
          button.click();
        }
      });
  };
});

describe('the card as a row', () => {
  const card = () =>
    [...document.querySelectorAll('button')].find((button) =>
      button.textContent.includes(INSTANCE.name),
    )!;

  it('should_keep_its_button_and_the_focus_through_a_change_of_view', () => {
    const [view, setView] = createSignal<InstanceCardView>('grid');
    // The card reads it within its JSX.
    // eslint-disable-next-line solid/reactivity
    mount(() => view());
    const button = card();
    button.focus();

    expect(button.textContent).not.toContain('Never played');

    setView('rows');
    flush();

    expect(card()).toBe(button);
    expect(document.activeElement).toBe(button);
    expect(button.textContent).toContain('Never played');
    expect(button.hasAttribute('view')).toBe(false);
  });

  it('should_tell_when_and_how_long_it_was_played', () => {
    mount(() => 'rows', {
      ...INSTANCE,
      lastPlayed: new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString(),
      timePlayed: 400 * 3600,
    });

    expect(card().textContent).toContain('3 days ago');
    expect(card().textContent).toContain('400 hr');
  });

  it.each<[InstanceCardView, Instance['installStage'], boolean]>([
    ['grid', 'not_installed', false],
    ['rows', 'not_installed', false],
    ['rows', 'installing', true],
    ['tile', 'installing', true],
  ])(
    'should_keep_the_blocked_button_in_sight_in_%s_when_%s: %s',
    (view, installStage, isInSight) => {
      mount(() => view, { ...INSTANCE, installStage });

      const launch = [...document.querySelectorAll('button')].find(isBlocked)!;

      // An install blocks it through `aria-disabled`.
      expect(launch.classList.contains('aria-disabled:opacity-90')).toBe(
        isInSight,
      );
      expect(launch.classList.contains('disabled:opacity-0')).toBe(!isInSight);
    },
  );

  it.each<InstanceCardView>(['grid', 'rows'])(
    'should_say_that_it_is_not_installed_in_%s',
    (view) => {
      mount(() => view, { ...INSTANCE, installStage: 'not_installed' });

      expect(card().textContent).toContain('Not installed');
    },
  );

  it('should_launch_from_the_row', async () => {
    mount(() => 'rows');

    named('button', 'Play: Sky pack')!.click();

    await waitUntil(() => expect(commands.launch.mock.calls).toEqual([['a']]));
  });
});

describe('the card as a tile', () => {
  it('should_say_not_installed_in_place_of_the_version_when_it_is_not_installed', () => {
    mount(() => 'tile', {
      ...INSTANCE,
      installStage: 'not_installed',
      gameVersion: '1.21.4',
    });

    expect(document.body.textContent).toContain('Not installed');
    expect(document.body.textContent).not.toContain('1.21.4');
  });
});

describe('launching from the card', () => {
  it('should_keep_the_focus_when_play_becomes_stop_and_play_again', () => {
    mount();
    named('button', 'Play: Sky pack')!.focus();

    startLaunch();
    startGame();
    expect(document.activeElement).toBe(named('button', 'Stop: Sky pack'));

    tellProcess(false);
    expect(document.activeElement).toBe(named('button', 'Play: Sky pack'));
  });

  it('should_send_one_launch_for_a_double_press_and_another_once_it_is_over', async () => {
    const answer = deferred<void>();
    commands.launch.mockReturnValueOnce(answer.promise);
    mount();
    onTestFinished(() => answer.resolve());
    const press = () => named('button', 'Play: Sky pack')!.click();

    press();
    await letMutationsRun();
    flush();
    press();
    await letMutationsRun();

    expect(commands.launch.mock.calls).toEqual([['a']]);

    answer.resolve();
    await letMutationsRun();
    flush();
    press();
    await letMutationsRun();

    expect(commands.launch).toHaveBeenCalledTimes(2);
  });

  it('should_launch_from_the_menu', async () => {
    mount();

    await chooseInMenu('Play');

    await waitUntil(() => expect(commands.launch.mock.calls).toEqual([['a']]));
  });
});

describe.each([
  ['the button of the card', () => named('button', 'Stop: Sky pack')!.click()],
  ['the menu', () => chooseInMenu('Stop')],
])('stopping by %s', (_way, pressStop) => {
  it.each([
    ['a running game', startGame],
    ['a launch', startLaunch],
  ])('should_send_stop_for_%s', async (_what, happen) => {
    mount();
    happen();

    await pressStop();

    await waitUntil(() => expect(commands.stop.mock.calls).toEqual([['a']]));
  });
});

describe('removing from the card', () => {
  it('should_remove_the_instance_once_the_removal_is_confirmed', async () => {
    const answer = deferred<void>();
    commands.remove.mockReturnValue(answer.promise);
    mount();
    await askToRemove();
    expect(commands.remove).not.toHaveBeenCalled();

    confirmRemoval();

    await waitUntil(() => expect(commands.remove.mock.calls).toEqual([['a']]));
    // Held off while the removal runs.
    const launch = () => named('button', 'Play: Sky pack') as HTMLButtonElement;
    await waitUntil(() => expect(isBlocked(launch())).toBe(true));

    answer.resolve();
    await waitUntil(() => expect(isBlocked(launch())).toBe(false));
  });

  it('should_remove_nothing_when_the_confirmation_is_refused', async () => {
    mount();
    await askToRemove();

    named('[role="dialog"] button', 'Cancel')!.click();
    await letMutationsRun();

    expect(commands.remove).not.toHaveBeenCalled();
    await waitUntil(() => expect(confirmation()).toBeNull());
  });

  it('should_refuse_at_once_with_no_confirmation_while_the_game_runs', async () => {
    mount();
    startGame();

    await chooseRemove();

    await waitUntil(() => expect(toastStop()).toBeDefined());
    expect(document.body.textContent).toContain('Stop the game to delete');
    expect(confirmation()).toBeNull();
    expect(commands.remove).not.toHaveBeenCalled();
  });

  it.each([
    ['the game has started', startGame, 'Stop the game to delete'],
    ['a launch has begun', startLaunch, 'is launching'],
  ])(
    'should_remove_nothing_when_%s_during_the_confirmation',
    async (_case, happen, reason) => {
      mount();
      await askToRemove();

      happen();
      confirmRemoval();
      await letMutationsRun();

      expect(commands.remove).not.toHaveBeenCalled();
      await waitUntil(() => expect(toastStop()).toBeDefined());
      expect(document.body.textContent).toContain(reason);
    },
  );
});

describe('Stop on the refusal of a removal', () => {
  /** A removal confirmed after the instance got busy: the refusal is shown. */
  const refuse = async (happen: () => void) => {
    mount();
    await askToRemove();
    happen();
    confirmRemoval();
    await waitUntil(() => expect(toastStop()).toBeDefined());
  };

  it('should_stop_the_game_read_the_processes_again_and_remove_nothing', async () => {
    await refuse(startGame);

    toastStop()!.click();

    await waitUntil(() => expect(toastStop()).toBeUndefined());
    expect(commands.stop.mock.calls).toEqual([['a']]);
    expect(backend.listProcesses).toHaveBeenCalledOnce();
    expect(commands.remove).not.toHaveBeenCalled();
  });

  it('should_call_a_launch_off', async () => {
    await refuse(startLaunch);

    toastStop()!.click();
    await waitUntil(() => expect(commands.stop.mock.calls).toEqual([['a']]));

    backend.instance!({
      payload: { event: 'launch_ended', instanceId: 'a' },
    });
    flush();

    await waitUntil(() => expect(toastStop()).toBeUndefined());
    expect(commands.remove).not.toHaveBeenCalled();
  });

  it('should_close_by_itself_when_the_game_is_over', async () => {
    await refuse(startGame);

    tellProcess(false);

    await waitUntil(() => expect(toastStop()).toBeUndefined());
    expect(commands.stop).not.toHaveBeenCalled();
  });
});
