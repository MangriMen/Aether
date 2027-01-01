import { createRouter, memoryHistory, useLocation } from '@solidjs/router';
import { QueryClient, QueryClientProvider } from '@tanstack/solid-query';
import { createSignal, flush } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Instance } from '@/features/instance';

import { renderWithLanguage } from '@/test/renderWithLanguage';
import { waitUntil } from '@/test/waitUntil';

// The block with its real actions and running instances, over the backend commands they send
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
}));

vi.mock('@/platform/ipc', () => ({
  // Play asks for the accounts first.
  authCommands: { listAccounts: async () => [{ id: 'player' }] },
  instanceCommands: commands,
  instanceEvents: {},
  applicationCommands: {},
  pluginsCommands: {},
  importersCommands: {},
  useSnapshotListener: () => {},
}));

vi.mock('@/features/process', () => ({
  listRunningProcesses: backend.listProcesses,
  useRunningProcessesListener: (callback: (update: unknown) => void) => {
    backend.process = callback;
  },
}));

import { RunningInstancesProvider } from '@/features/instance';

import { InstanceHero } from '../InstanceHero';

const INSTANCE = {
  id: 'a',
  name: 'Sky pack',
  loader: 'fabric',
  gameVersion: '1.21.4',
  installStage: 'installed',
  lastPlayed: null,
  timePlayed: 0,
} as Instance;

const holds = { menu: vi.fn(), dialog: vi.fn() };

let path = '';

const mount = (
  getInstance: () => Instance = () => INSTANCE,
  isPinned = false,
) => {
  const Block = () => {
    const location = useLocation();

    return (
      <QueryClientProvider client={new QueryClient()}>
        <RunningInstancesProvider>
          <span>
            {(() => {
              path = location.pathname;
              return '';
            })()}
          </span>
          <InstanceHero
            instance={getInstance()}
            isPinned={isPinned}
            onMenuOpenChange={holds.menu}
            onDialogOpenChange={holds.dialog}
          />
        </RunningInstancesProvider>
      </QueryClientProvider>
    );
  };

  const Router = createRouter({
    history: memoryHistory('/'),
    routes: [{ path: '*', component: Block }],
  });

  renderWithLanguage(() => <Router />);
};

const button = (name: string) =>
  [...document.querySelectorAll('button')].find(
    (element) =>
      (element.getAttribute('aria-label') ?? element.textContent.trim()) ===
      name,
  );

const block = () => document.querySelector('section')!;

const press = (element: Element, key: string) => {
  element.dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
  );
  flush();
};

const menuItem = (name: string) =>
  [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
    (element) => element.textContent.trim() === name,
  );

const dialog = () => document.querySelector('[role="dialog"]');

beforeEach(() => {
  // jsdom has no scrolling; a menu calls it on its trigger.
  Element.prototype.scrollIntoView = () => {};
  // Nor a canvas to measure a name with.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  path = '';
  holds.menu.mockClear();
  holds.dialog.mockClear();
  commands.launch.mockReset().mockResolvedValue(undefined);
  commands.stop.mockReset().mockResolvedValue(undefined);
  commands.list.mockReset().mockResolvedValue([INSTANCE]);
  backend.listProcesses.mockReset().mockResolvedValue([]);
});

describe('InstanceHero', () => {
  it('should_name_the_instance_and_tell_what_it_is', () => {
    mount();

    expect(block().getAttribute('aria-label')).toBe('Last instance');
    expect(block().querySelector('h3')?.textContent).toBe('Sky pack');
    expect(block().textContent).toContain('Fabric 1.21.4');
    expect(block().textContent).toContain('Never played');
  });

  it('should_mark_the_instance_when_it_is_pinned', () => {
    mount(undefined, true);

    const mark = block().querySelector<HTMLElement>('[role="img"]')!;
    expect(mark.getAttribute('aria-label')).toBe('Pinned');
    expect(mark.tabIndex).toBe(0);
  });

  it('should_play_and_stop_with_the_same_button', async () => {
    mount();
    const play = button('Play')!;
    play.focus();
    play.click();

    await waitUntil(() => expect(commands.launch.mock.calls).toEqual([['a']]));

    backend.process!({ instanceId: 'a', processId: 'p', isRunning: true });
    flush();

    expect(button('Stop')).toBe(play);
    expect(document.activeElement).toBe(play);
    expect(block().textContent).toContain('Running');
  });

  it('should_open_the_page_of_the_instance', async () => {
    mount();

    button('Open')!.click();

    await waitUntil(() => expect(path).toBe('/instances/a'));
  });

  it('should_leave_play_out_of_the_menu_beside_the_button', async () => {
    mount();
    press(button('More actions')!, 'Enter');
    await waitUntil(() => expect(menuItem('Remove')).toBeDefined());

    expect(menuItem('Play')).toBeUndefined();
    expect(menuItem('Open folder')).toBeDefined();
  });

  it('should_offer_only_to_open_one_that_is_not_installed', () => {
    mount(() => ({ ...INSTANCE, installStage: 'not_installed' }));

    expect(button('Play')).toBeUndefined();
    expect(button('Open')).toBeDefined();
    expect(block().textContent).toContain('Not installed');
  });

  it('should_ask_about_a_removal_with_the_focus_on_cancel', async () => {
    mount();
    press(button('More actions')!, 'Enter');
    await waitUntil(() => expect(menuItem('Remove')).toBeDefined());

    press(menuItem('Remove')!, 'Enter');

    await waitUntil(() =>
      expect(document.activeElement?.textContent).toBe('Cancel'),
    );
    expect(dialog()).not.toBeNull();
    expect(holds.dialog).toHaveBeenLastCalledWith(true);
  });

  it('should_drop_the_question_when_the_instance_is_another', async () => {
    const [instance, setInstance] = createSignal(INSTANCE);
    // The block reads it within its JSX.
    // eslint-disable-next-line solid/reactivity
    mount(() => instance());
    press(button('More actions')!, 'Enter');
    await waitUntil(() => expect(menuItem('Remove')).toBeDefined());
    press(menuItem('Remove')!, 'Enter');
    await waitUntil(() => expect(dialog()).not.toBeNull());

    setInstance({ ...INSTANCE, id: 'b', name: 'Caves' });
    flush();

    await waitUntil(() => expect(dialog()).toBeNull());
    expect(commands.remove).not.toHaveBeenCalled();
  });

  it('should_close_the_menu_when_the_instance_is_another', async () => {
    const [instance, setInstance] = createSignal(INSTANCE);
    // The block reads it within its JSX.
    // eslint-disable-next-line solid/reactivity
    mount(() => instance());
    press(button('More actions')!, 'Enter');
    await waitUntil(() => expect(menuItem('Remove')).toBeDefined());

    setInstance({ ...INSTANCE, id: 'b', name: 'Caves' });
    flush();

    await waitUntil(() => expect(menuItem('Remove')).toBeUndefined());
  });

  it('should_keep_the_focus_in_the_block_when_the_instance_is_another', () => {
    const [instance, setInstance] = createSignal(INSTANCE);
    // The block reads it within its JSX.
    // eslint-disable-next-line solid/reactivity
    mount(() => instance());
    button('Open')!.focus();

    setInstance({ ...INSTANCE, id: 'b', name: 'Caves' });
    flush();

    expect(document.activeElement).toBe(button('More actions'));
  });
});
