import { createRouter, memoryHistory } from '@solidjs/router';
import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GlobalDialogRenderer, useGlobalDialog } from '@/shared/dialogs';
import { button } from '@/test/dom';
import { setupQueryTest } from '@/test/queryTest';
import { settle } from '@/test/settle';
import { letMutationsRun, waitUntil } from '@/test/waitUntil';

type Group = { id: string; name: string; instanceIds: string[] };
type Edit = { addInstanceIds: string[]; removeInstanceIds: string[] };

const commands = vi.hoisted(() => ({
  list: vi.fn(),
  listBroken: vi.fn(),
  listLaunching: vi.fn(),
  getPinned: vi.fn(),
  listGroups: vi.fn(),
  editGroup: vi.fn(),
  createGroup: vi.fn(),
  remove: vi.fn(),
}));

vi.mock('@/platform/ipc', () => ({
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

vi.mock('../../lib/useAddInstance', () => ({
  useAddInstance: () => ({ create: vi.fn(), openCatalog: vi.fn() }),
}));

import { RunningInstancesProvider } from '@/features/instance';

import { ARRANGEMENT_STORAGE_KEY } from '../../model/instanceArrangementStore';
import { resetInstanceFilterSession } from '../../model/instanceFilterStore';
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

const FOUR = [
  instance('alpha', '2026-04-01'),
  instance('beta', '2026-03-01'),
  instance('gamma', '2026-02-01'),
  instance('delta', '2026-01-01'),
];

const group = (id: string, ...instanceIds: string[]): Group => ({
  id,
  name: id,
  instanceIds,
});

/** What the core would keep. */
let groups: Group[] = [];

const { mount, unmountAll } = setupQueryTest();

beforeEach(() => {
  // jsdom has no scrolling; a menu calls it on its trigger. Nor a canvas to measure a name with.
  Element.prototype.scrollIntoView = () => {};
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  groups = [group('One', 'alpha', 'beta'), group('Two')];
  commands.list.mockImplementation(async () => FOUR);
  commands.listBroken.mockImplementation(async () => []);
  commands.listLaunching.mockImplementation(async () => []);
  commands.getPinned.mockImplementation(async () => null);
  commands.listGroups.mockImplementation(async () => structuredClone(groups));
  commands.createGroup.mockImplementation(
    async (name: string, instanceIds: string[]) => {
      groups.push({ id: name, name, instanceIds });
      return name;
    },
  );
  commands.editGroup.mockImplementation(async (id: string, edit: Edit) => {
    const changed = groups.find((item) => item.id === id)!;
    changed.instanceIds = [
      ...changed.instanceIds.filter(
        (member) => !edit.removeInstanceIds.includes(member),
      ),
      ...edit.addInstanceIds,
    ];
    return null;
  });
});

afterEach(() => {
  unmountAll();
  localStorage.clear();
  resetInstanceFilterSession();
  vi.clearAllMocks();

  const [, setStore] = useGlobalDialog();
  setStore((store) => {
    store.dialogs = {};
  });
  settle();
});

const show = async (grouping = 'custom') => {
  localStorage.setItem(ARRANGEMENT_STORAGE_KEY, JSON.stringify({ grouping }));

  const Page = () => (
    <RunningInstancesProvider>
      <InstancesPanel />
      <GlobalDialogRenderer />
    </RunningInstancesProvider>
  );
  const Router = createRouter({
    history: memoryHistory('/'),
    routes: [{ path: '*', component: Page }],
  });

  const view = mount(() => <Router />);

  await waitUntil(() =>
    expect(view.container.querySelector('section')).not.toBeNull(),
  );

  return view;
};

/** The first card of the instance in the list. */
const card = (container: HTMLElement, id: string) =>
  [
    ...container.querySelectorAll<HTMLElement>(
      `[data-card-slot] [data-flight-scope="${id}"] [data-arrow-nav-item]`,
    ),
  ].find((element) => !element.closest('[hidden]'))!;

const press = (element: Element, key: string) => {
  element.dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
  );
  flush();
};

const item = (role: string, label: string) =>
  [...document.querySelectorAll<HTMLElement>(`[role="${role}"]`)].find(
    (element) => element.textContent.trim() === label,
  );

const checkbox = (name: string) => item('menuitemcheckbox', name)!;

const openContextMenu = async (trigger: HTMLElement) => {
  trigger.focus();
  trigger.dispatchEvent(
    new MouseEvent('contextmenu', { bubbles: true, cancelable: true }),
  );
  await waitUntil(() => expect(item('menuitem', 'Remove')).toBeDefined());
};

const openGroups = async () => {
  await waitUntil(() => expect(item('menuitem', 'Groups')).toBeDefined());
  item('menuitem', 'Groups')!.focus();
  press(item('menuitem', 'Groups')!, 'ArrowRight');
  await waitUntil(() => expect(checkbox('One')).toBeDefined());
};

const toggle = (name: string) => {
  checkbox(name).focus();
  press(checkbox(name), ' ');
};

const closeMenu = async () => {
  press(document.activeElement!, 'Escape');
  await waitUntil(() => expect(item('menuitem', 'Remove')).toBeUndefined());
};

const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');

const checkedInDialog = () =>
  [...dialog()!.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')]
    .filter((input) => input.checked)
    .map((input) => input.closest('[role="group"]')!.textContent);

describe('the groups in the menu of an instance', () => {
  it('should_send_the_difference_only_after_the_menu_is_closed', async () => {
    const { container } = await show();
    await openContextMenu(card(container, 'alpha'));
    await openGroups();
    expect(checkbox('One').getAttribute('aria-checked')).toBe('true');
    expect(checkbox('Two').getAttribute('aria-checked')).toBe('false');

    toggle('One');
    toggle('Two');

    expect(checkbox('Two').getAttribute('aria-checked')).toBe('true');
    await letMutationsRun();
    expect(commands.editGroup).not.toHaveBeenCalled();

    await closeMenu();

    await waitUntil(() =>
      expect(commands.editGroup.mock.calls).toEqual([
        ['One', { addInstanceIds: [], removeInstanceIds: ['alpha'] }],
        ['Two', { addInstanceIds: ['alpha'], removeInstanceIds: [] }],
      ]),
    );
  });

  it('should_send_nothing_when_a_check_is_put_and_taken_off', async () => {
    const { container } = await show();
    await openContextMenu(card(container, 'alpha'));
    await openGroups();

    toggle('Two');
    toggle('Two');
    await closeMenu();
    await letMutationsRun();

    expect(commands.editGroup).not.toHaveBeenCalled();
  });

  it('should_keep_the_question_before_a_removal_and_send_after_it', async () => {
    const { container } = await show();
    await openContextMenu(card(container, 'alpha'));
    await openGroups();
    toggle('One');

    item('menuitem', 'Remove')!.focus();
    press(item('menuitem', 'Remove')!, 'Enter');

    await waitUntil(() => expect(dialog()).not.toBeNull());
    await letMutationsRun();
    expect(commands.editGroup).not.toHaveBeenCalled();

    button(dialog()!, 'Cancel')!.click();

    await waitUntil(() => expect(commands.editGroup).toHaveBeenCalledTimes(1));
    expect(commands.remove).not.toHaveBeenCalled();
  });

  it('should_focus_the_neighbour_when_the_card_leaves_its_group', async () => {
    const { container } = await show();
    const left = card(container, 'alpha');
    await openContextMenu(left);
    await openGroups();
    toggle('One');

    await closeMenu();

    await waitUntil(() => expect(left.isConnected).toBe(false));
    await waitUntil(() =>
      expect(document.activeElement).toBe(card(container, 'beta')),
    );
  });

  it('should_open_the_dialog_with_the_instance_from_the_menu_of_a_card', async () => {
    const { container } = await show('loader');
    await openContextMenu(card(container, 'beta'));
    await openGroups();

    item('menuitem', 'New group…')!.focus();
    press(item('menuitem', 'New group…')!, 'Enter');

    await waitUntil(() => expect(dialog()).not.toBeNull());
    await waitUntil(() => expect(checkedInDialog()).toEqual(['beta']));
    const name =
      dialog()!.querySelector<HTMLInputElement>('input[type="text"]')!;
    // The menu has given the focus back to the card by then, not after.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(document.activeElement).toBe(name);

    // From a list by the loader: the new group is to be seen.
    name.value = 'Three';
    name.dispatchEvent(new InputEvent('input', { bubbles: true }));
    flush();
    button(dialog()!, 'Create')!.click();

    await waitUntil(() =>
      expect(localStorage.getItem(ARRANGEMENT_STORAGE_KEY)).toContain(
        '"grouping":"custom"',
      ),
    );
  });

  it('should_open_the_dialog_with_the_instance_from_the_menu_of_the_block', async () => {
    const { container } = await show();
    press(
      container.querySelector('section [aria-label="More actions"]')!,
      'Enter',
    );
    await openGroups();

    item('menuitem', 'New group…')!.focus();
    press(item('menuitem', 'New group…')!, 'Enter');

    await waitUntil(() => expect(dialog()).not.toBeNull());
    await waitUntil(() => expect(checkedInDialog()).toEqual(['alpha']));
  });

  it('should_offer_no_groups_when_there_are_few_instances', async () => {
    commands.list.mockImplementation(async () => FOUR.slice(2));
    const { container } = await show();
    await waitUntil(() => expect(card(container, 'delta')).toBeDefined());

    await openContextMenu(card(container, 'delta'));
    expect(item('menuitem', 'Groups')).toBeUndefined();
    await closeMenu();

    press(
      container.querySelector('section [aria-label="More actions"]')!,
      'Enter',
    );
    await waitUntil(() => expect(item('menuitem', 'Remove')).toBeDefined());
    expect(item('menuitem', 'Groups')).toBeUndefined();
  });
});
