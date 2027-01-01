import { createRouter, memoryHistory } from '@solidjs/router';
import { flush } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({
  launch: vi.fn(),
  list: vi.fn(),
  listLaunching: vi.fn(),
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
  listRunningProcesses: vi.fn().mockResolvedValue([]),
  useRunningProcessesListener: () => {},
}));

import { RunningInstancesProvider } from '@/features/instance';

import { RecentInstances } from '../RecentInstances';

const { mount } = setupQueryTest();

const instance = (id: string, day: string) => ({
  id,
  name: id,
  installStage: 'installed',
  gameVersion: '1.21.4',
  loader: 'fabric',
  timePlayed: '0',
  created: '2026-01-01T00:00:00Z',
  lastPlayed: `2026-02-${day}T00:00:00Z`,
});

/** Room for the gap above the list and this many rows: jsdom has no layout of its own. */
const giveRoomFor = (rows: number) => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
    DOMRect.fromRect({ width: 60, height: 8 + rows * 48 }),
  );
};

const onSelect = vi.fn();
let path: () => string;

const render = async (url = '/', isExpanded = false) => {
  const history = memoryHistory(url);
  path = () => history.get();

  const Router = createRouter({
    history,
    routes: [
      {
        path: '*',
        component: () => (
          <RunningInstancesProvider>
            <RecentInstances
              isExpanded={isExpanded}
              onSelect={onSelect}
              getInstallFraction={(id) => (id === 'new' ? 0.62 : null)}
            />
          </RunningInstancesProvider>
        ),
      },
    ],
  });

  const { container } = mount(() => <Router />);

  await waitUntil(() => expect(rows(container).length).toBeGreaterThan(0));

  return container;
};

const rows = (container: HTMLElement) => [
  ...container.querySelectorAll<HTMLElement>('[data-arrow-nav-item]'),
];

const names = (container: HTMLElement) =>
  rows(container).map((row) => row.getAttribute('aria-label'));

const menuItem = (name: string) =>
  [...document.querySelectorAll<HTMLElement>('[role=menuitem]')].find(
    (item) => item.textContent === name,
  );

const openMenu = async (row: HTMLElement) => {
  row.dispatchEvent(
    new MouseEvent('contextmenu', { bubbles: true, cancelable: true }),
  );
  await waitUntil(() => expect(menuItem('Settings')).toBeDefined());
};

const chooseSettings = () => {
  menuItem('Settings')!.dispatchEvent(
    new MouseEvent('pointerup', { bubbles: true, button: 0 }),
  );
  flush();
};

beforeEach(() => {
  onSelect.mockReset();
  commands.launch.mockReset().mockResolvedValue(undefined);
  commands.listLaunching.mockReset().mockResolvedValue([]);
  commands.list
    .mockReset()
    .mockResolvedValue([
      instance('old', '01'),
      instance('new', '03'),
      instance('middle', '02'),
    ]);
  giveRoomFor(2);
});

describe('RecentInstances', () => {
  it('should_list_as_many_as_fit_and_mark_the_open_one_on_its_settings_too', async () => {
    const container = await render('/instances/old/settings');

    expect(names(container)).toEqual(['Open new', 'Open old']);
    expect(rows(container)[1]!.getAttribute('aria-current')).toBe('page');
  });

  it('should_show_how_far_an_install_is_when_something_counts_it', async () => {
    commands.list.mockResolvedValue([
      { ...instance('new', '03'), installStage: 'installing' },
      { ...instance('old', '01'), installStage: 'installing' },
    ]);
    const container = await render();

    expect(names(container)).toEqual([
      'Open new, installing 62%',
      'Open old, installing',
    ]);
    expect(
      rows(container).map((row) => !!row.querySelector('[data-install-fill]')),
    ).toEqual([true, false]);
  });

  it('should_open_the_page_of_the_instance_and_tell_of_the_choice', async () => {
    const container = await render();

    rows(container)[0]!.click();

    await waitUntil(() => expect(path()).toBe('/instances/new'));
    expect(onSelect).toHaveBeenCalledOnce();
  });

  it('should_launch_from_its_row_without_leaving_the_page', async () => {
    const container = await render('/', true);

    container.querySelector<HTMLElement>('[data-recent-play]')!.click();
    flush();

    await waitUntil(() => expect(commands.launch).toHaveBeenCalled());
    expect(path()).toBe('/');
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('should_open_the_settings_of_the_open_instance_over_its_own_page', async () => {
    const container = await render('/instances/new');

    await openMenu(rows(container)[0]!);
    chooseSettings();

    await waitUntil(() => expect(path()).toBe('/instances/new/settings'));
  });

  it('should_offer_no_groups_when_the_menu_is_of_the_sidebar', async () => {
    const container = await render();

    await openMenu(rows(container)[0]!);

    expect(menuItem('Groups')).toBeUndefined();
  });

  it('should_open_the_settings_of_another_instance_over_the_home_page', async () => {
    const container = await render('/instances/new');

    await openMenu(rows(container)[1]!);
    chooseSettings();

    await waitUntil(() => expect(path()).toBe('/instance-settings/middle'));
  });

  it('should_keep_the_card_when_a_launch_blocks_the_focused_button', async () => {
    const container = await render();

    rows(container)[0]!.dispatchEvent(
      new PointerEvent('pointerenter', { pointerType: 'mouse' }),
    );
    flush();

    const play = () =>
      document.querySelector<HTMLButtonElement>(
        '[data-popper-positioner] [data-recent-play]',
      );
    await waitUntil(() => expect(play()).not.toBeNull());

    // What Chromium sends when the focused button gets disabled; jsdom does not.
    play()!.disabled = true;
    play()!.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    await Promise.resolve();
    flush();

    expect(play()).not.toBeNull();
    expect(document.activeElement).toBe(rows(container)[0]);
  });

  it('should_leave_tab_to_the_browser_when_the_play_button_is_in_the_row', async () => {
    const container = await render('/', true);
    const play = container.querySelector<HTMLElement>('[data-recent-play]')!;
    play.focus();

    // Moving the focus to the row here would bring Tab back to this button for good.
    play.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }),
    );

    expect(document.activeElement).toBe(play);
  });

  it('should_go_on_from_the_row_when_tab_leaves_the_play_button_of_the_card', async () => {
    const container = await render();
    rows(container)[0]!.dispatchEvent(
      new PointerEvent('pointerenter', { pointerType: 'mouse' }),
    );
    flush();

    const play = () =>
      document.querySelector<HTMLElement>(
        '[data-popper-positioner] [data-recent-play]',
      );
    await waitUntil(() => expect(play()).not.toBeNull());
    play()!.focus();
    play()!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }),
    );

    expect(document.activeElement).toBe(rows(container)[0]);
  });

  it('should_leave_modified_arrows_to_the_shortcuts', async () => {
    const container = await render();

    const press = (altKey: boolean) => {
      const event = new KeyboardEvent('keydown', {
        key: 'ArrowLeft',
        altKey,
        bubbles: true,
        cancelable: true,
      });
      rows(container)[0]!.dispatchEvent(event);

      return event.defaultPrevented;
    };

    expect(press(false)).toBe(true);
    expect(press(true)).toBe(false);
  });

  it('should_show_the_card_to_a_resting_pointer_and_not_after_a_press', async () => {
    const container = await render();
    const row = rows(container)[0]!;

    const hover = (type: string) => {
      row.dispatchEvent(
        new PointerEvent(type, { bubbles: false, pointerType: 'mouse' }),
      );
      flush();
    };

    const card = () => document.querySelector('[data-popper-positioner]');

    hover('pointerenter');
    await waitUntil(() => expect(card()?.textContent).toContain('1.21.4'));

    row.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    await waitUntil(() => expect(card()).toBeNull());

    hover('pointerenter');
    // Longer than the card waits before opening.
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(card()).toBeNull();
  });
});
