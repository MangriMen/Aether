import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as InstanceModule from '@/features/instance';

import { GlobalDialogRenderer, useGlobalDialog } from '@/shared/dialogs';
import { deferred } from '@/test/deferred';
import { button } from '@/test/dom';
import { hasSkeleton, setupQueryTest } from '@/test/queryTest';
import { runningInstancesValue } from '@/test/runningInstances';
import { settle } from '@/test/settle';
import { waitUntil } from '@/test/waitUntil';

type Group = { id: string; name: string; instanceIds: string[] };

const commands = vi.hoisted(() => ({
  list: vi.fn(),
  listBroken: vi.fn(),
  getPinned: vi.fn(),
  listGroups: vi.fn(),
  createGroup: vi.fn(),
  editGroup: vi.fn(),
  removeGroup: vi.fn(),
  moveGroup: vi.fn(),
}));

vi.mock('@/platform/ipc', () => ({ instanceCommands: commands }));

vi.mock('@/features/instance', async (importOriginal) => ({
  ...(await importOriginal<typeof InstanceModule>()),
  useRunningInstancesContext: () => runningInstancesValue(),
}));

vi.mock('../../lib/useAddInstance', () => ({
  useAddInstance: () => ({ create: vi.fn(), openCatalog: vi.fn() }),
}));

vi.mock('../InstanceControlledCard', () => ({
  InstanceControlledCard: (props: { instance: { id: string } }) => (
    <button data-arrow-nav-item='' data-card={props.instance.id} />
  ),
}));

vi.mock('../InstanceHero', () => ({
  InstanceHero: (props: { instance: { id: string } }) => (
    <div data-hero={props.instance.id} />
  ),
}));

import { COLLAPSED_STORAGE_KEY } from '../../model/collapsedGroupsStore';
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
  // jsdom has no scrolling; a menu calls it on its trigger.
  Element.prototype.scrollIntoView = () => {};
  groups = [];
  commands.list.mockImplementation(async () => FOUR);
  commands.listBroken.mockImplementation(async () => []);
  commands.getPinned.mockImplementation(async () => null);
  commands.listGroups.mockImplementation(async () => structuredClone(groups));
  commands.createGroup.mockImplementation(
    async (name: string, instanceIds: string[]) => {
      groups.push({ id: name, name, instanceIds });
      return name;
    },
  );
  commands.removeGroup.mockImplementation(async (id: string) => {
    groups = groups.filter((item) => item.id !== id);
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

const show = (grouping = 'custom') => {
  localStorage.setItem(ARRANGEMENT_STORAGE_KEY, JSON.stringify({ grouping }));

  return mount(() => (
    <>
      <InstancesPanel />
      <GlobalDialogRenderer />
    </>
  ));
};

const stored = () =>
  JSON.parse(localStorage.getItem(ARRANGEMENT_STORAGE_KEY)!) as {
    grouping: string;
    view?: string;
  };

const cards = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLElement>('[data-card]')]
    .filter((card) => !card.closest('[hidden]'))
    .map((card) => card.dataset.card);

const headers = (container: HTMLElement) =>
  [...container.querySelectorAll('h3')]
    .filter((header) => !header.closest('[hidden]'))
    .map((header) => header.textContent);

const card = (container: HTMLElement, id: string, at = 0) =>
  container.querySelectorAll<HTMLElement>(`[data-card="${id}"]`)[at]!;

const press = (element: Element, key: string) => {
  element.dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
  );
  flush();
};

const menuItem = (role: string, label: string) =>
  [...document.querySelectorAll<HTMLElement>(`[role="${role}"]`)].find(
    (element) => element.textContent.includes(label),
  );

const chooseInMenu = async (
  trigger: Element,
  label: string,
  role = 'menuitem',
) => {
  press(trigger, 'Enter');
  await waitUntil(() => expect(menuItem(role, label)).toBeDefined());
  press(menuItem(role, label)!, 'Enter');
};

const byLabel = (container: HTMLElement, label: string) =>
  container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;

const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');

/** Reads anew, as after an event of the core. */
const refresh = async (client: { invalidateQueries: () => Promise<void> }) => {
  await client.invalidateQueries();
  flush();
};

describe('InstancesPanel with the groups of the user', () => {
  it.each([
    { name: 'there are no instances', list: async () => [] },
    { name: 'there are two instances', list: async () => FOUR.slice(2) },
    { name: 'the instances load', list: () => new Promise(() => {}) },
    {
      name: 'the instances fail to load',
      list: () => Promise.reject(new Error('failed')),
    },
  ])('should_show_no_empty_group_when_$name', async ({ list }) => {
    groups = [group('Empty')];
    commands.list.mockImplementation(list);
    const { container, client } = show();

    await waitUntil(() => expect(client.isFetching()).toBeLessThanOrEqual(1));

    expect(headers(container)).toEqual([]);
    expect(container.textContent).not.toContain('Nothing here yet');
  });

  it('should_show_an_empty_group_when_there_are_many_instances', async () => {
    groups = [group('Empty')];
    const { container } = show();

    await waitUntil(() =>
      expect(headers(container)).toEqual(['Empty0', 'Others4']),
    );
    expect(button(container, 'Add instances')).toBeDefined();

    setSearchQuery('alpha');
    flush();

    expect(headers(container)).toEqual(['Others1']);
  });

  it('should_act_as_without_groups_when_there_is_none', async () => {
    const { container } = show();

    await waitUntil(() => expect(cards(container)).toHaveLength(3));

    // The instance of the block is not listed again.
    expect(cards(container)).toEqual(['beta', 'gamma', 'delta']);
    expect(headers(container)).toEqual([]);
  });

  it('should_wait_for_the_groups_without_showing_the_list_first', async () => {
    const answer = deferred<Group[]>();
    commands.listGroups.mockImplementation(() => answer.promise);
    const { container } = show();

    await waitUntil(() => expect(hasSkeleton(container)).toBe(true));
    expect(cards(container)).toEqual([]);

    answer.resolve([group('Main', 'alpha')]);

    await waitUntil(() =>
      expect(headers(container)).toEqual(['Main1', 'Others3']),
    );
  });

  it('should_keep_the_chosen_groups_when_they_fail_and_the_view_is_changed', async () => {
    commands.listGroups.mockImplementation(() =>
      Promise.reject(new Error('failed')),
    );
    const { container } = show();

    await waitUntil(() =>
      expect(container.textContent).toContain('Could not load the groups'),
    );
    expect(cards(container)).toEqual(['beta', 'gamma', 'delta']);

    await chooseInMenu(
      byLabel(container, 'Order, groups and view'),
      'Rows',
      'menuitemradio',
    );

    expect(stored()).toMatchObject({ grouping: 'custom', view: 'rows' });

    groups = [group('Main', 'alpha')];
    commands.listGroups.mockImplementation(async () => groups);
    button(container, 'Retry')!.click();

    await waitUntil(() =>
      expect(headers(container)).toEqual(['Main1', 'Others3']),
    );
  });

  it('should_count_instances_and_not_their_copies_when_searching', async () => {
    groups = [group('One', 'alpha', 'beta'), group('Two', 'alpha')];
    const { container } = show();
    await waitUntil(() =>
      expect(headers(container)).toEqual(['One2', 'Two1', 'Others2']),
    );

    setSearchQuery('alpha');
    flush();

    expect(headers(container)).toEqual(['One1', 'Two1']);
    expect(cards(container)).toEqual(['alpha', 'alpha']);
    expect(container.querySelector('[role="status"]')?.textContent).toBe(
      'Found: 1',
    );
  });

  it('should_focus_the_neighbour_when_one_copy_of_a_card_leaves', async () => {
    groups = [group('One', 'alpha', 'beta'), group('Two', 'alpha')];
    const { container, client } = show();
    await waitUntil(() => expect(cards(container)).toHaveLength(5));
    card(container, 'alpha').focus();

    groups = [group('One', 'beta'), group('Two', 'alpha')];
    await refresh(client);

    await waitUntil(() =>
      expect(document.activeElement).toBe(card(container, 'beta')),
    );
  });

  it('should_keep_the_card_of_one_group_when_another_group_changes', async () => {
    groups = [group('One', 'beta'), group('Two', 'alpha')];
    const { container, client } = show();
    await waitUntil(() => expect(cards(container)).toHaveLength(4));
    const node = card(container, 'alpha');

    groups = [group('One', 'beta', 'alpha'), group('Two', 'alpha')];
    await refresh(client);

    await waitUntil(() => expect(cards(container)).toHaveLength(5));
    expect(card(container, 'alpha', 1)).toBe(node);
  });

  it('should_switch_to_my_groups_when_a_group_is_created_from_the_menu', async () => {
    const { container } = show('loader');
    await waitUntil(() => expect(headers(container)).toEqual(['Fabric4']));

    await chooseInMenu(
      byLabel(container, 'Order, groups and view'),
      'New group…',
    );
    await waitUntil(() => expect(dialog()).not.toBeNull());

    const name =
      dialog()!.querySelector<HTMLInputElement>('input[type="text"]')!;
    name.value = 'Main';
    name.dispatchEvent(new InputEvent('input', { bubbles: true }));
    flush();
    button(dialog()!, 'Create')!.click();

    await waitUntil(() =>
      expect(headers(container)).toEqual(['Main0', 'Others4']),
    );
    expect(stored().grouping).toBe('custom');
  });

  it('should_ask_and_focus_the_next_heading_when_a_filled_group_is_removed', async () => {
    groups = [group('One', 'alpha'), group('Two', 'beta')];
    const { container } = show();
    await waitUntil(() => expect(headers(container)).toHaveLength(3));

    await chooseInMenu(
      byLabel(container, 'Actions for group One'),
      'Delete group…',
    );
    await waitUntil(() =>
      expect(document.body.textContent).toContain('Delete the group “One”?'),
    );
    expect(commands.removeGroup).not.toHaveBeenCalled();
    expect(button(document.body, 'Cancel')).toBeDefined();

    button(document.body, 'Remove')!.click();

    await waitUntil(() =>
      expect(headers(container)).toEqual(['Two1', 'Others3']),
    );
    await waitUntil(() =>
      expect(document.activeElement?.textContent).toBe('Two1'),
    );
  });

  it('should_remove_without_asking_when_the_group_is_empty', async () => {
    groups = [group('Empty'), group('Two', 'beta')];
    const { container } = show();
    await waitUntil(() => expect(headers(container)).toHaveLength(3));

    await chooseInMenu(
      byLabel(container, 'Actions for group Empty'),
      'Delete group…',
    );

    await waitUntil(() =>
      expect(document.activeElement?.textContent).toBe('Two1'),
    );
    expect(commands.removeGroup).toHaveBeenCalledWith('Empty');
    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
    expect(dialog()).toBeNull();
  });

  const heading = (container: HTMLElement, name: string) =>
    [...container.querySelectorAll<HTMLButtonElement>('h3 button')].find(
      (item) => item.textContent.startsWith(name),
    )!;

  const collapsed = () =>
    JSON.parse(localStorage.getItem(COLLAPSED_STORAGE_KEY) ?? '[]') as string[];

  it('should_keep_a_group_collapsed_when_the_page_is_mounted_again', async () => {
    groups = [group('One', 'alpha'), group('Two', 'beta')];
    const { container } = show();
    await waitUntil(() => expect(cards(container)).toHaveLength(4));

    heading(container, 'One').click();
    flush();

    expect(cards(container)).toEqual(['beta', 'gamma', 'delta']);
    expect(heading(container, 'One').getAttribute('aria-expanded')).toBe(
      'false',
    );
    expect(headers(container)).toEqual(['One1', 'Two1', 'Others2']);

    unmountAll();
    const again = show();

    await waitUntil(() =>
      expect(cards(again.container)).toEqual(['beta', 'gamma', 'delta']),
    );
  });

  it('should_open_what_is_collapsed_only_while_searching', async () => {
    groups = [group('One', 'alpha'), group('Two', 'beta')];
    localStorage.setItem(COLLAPSED_STORAGE_KEY, '["custom:One"]');
    const { container } = show();
    await waitUntil(() => expect(cards(container)).toHaveLength(3));

    setSearchQuery('alpha');
    flush();

    expect(cards(container)).toEqual(['alpha']);
    expect(heading(container, 'One').getAttribute('aria-expanded')).toBe(
      'true',
    );
    heading(container, 'One').click();
    flush();
    expect(collapsed()).toEqual(['custom:One']);

    setSearchQuery('');
    flush();

    expect(cards(container)).toEqual(['beta', 'gamma', 'delta']);
  });

  it('should_focus_the_heading_when_the_focused_card_is_collapsed_back', async () => {
    groups = [group('One', 'alpha'), group('Two', 'beta')];
    localStorage.setItem(COLLAPSED_STORAGE_KEY, '["custom:Two"]');
    const { container } = show();
    await waitUntil(() => expect(cards(container)).toHaveLength(3));

    setSearchQuery('beta');
    flush();
    card(container, 'beta').focus();
    setSearchQuery('');
    flush();

    await waitUntil(() =>
      expect(document.activeElement).toBe(heading(container, 'Two')),
    );
  });

  it('should_open_the_group_of_a_new_instance_when_it_is_collapsed', async () => {
    localStorage.setItem(
      COLLAPSED_STORAGE_KEY,
      '["loader:fabric","loader:forge"]',
    );
    const { container, client } = show('loader');
    await waitUntil(() => expect(headers(container)).toEqual(['Fabric4']));
    expect(cards(container)).toEqual([]);

    commands.list.mockImplementation(async () => [
      ...FOUR,
      instance('omega', '2026-05-01'),
    ]);
    await refresh(client);

    await waitUntil(() => expect(cards(container)).toHaveLength(5));
    expect(collapsed()).toEqual(['loader:forge']);
  });

  it('should_take_the_arrows_past_a_collapsed_group', async () => {
    groups = [
      group('One', 'alpha'),
      group('Two', 'beta'),
      group('Three', 'gamma'),
    ];
    localStorage.setItem(COLLAPSED_STORAGE_KEY, '["custom:Two"]');
    const { container } = show();
    await waitUntil(() => expect(cards(container)).toHaveLength(3));

    card(container, 'alpha').focus();
    press(card(container, 'alpha'), 'ArrowRight');

    expect(document.activeElement).toBe(card(container, 'gamma'));
  });

  it.each([
    { label: 'Move up', from: 'Two', order: ['Two', 'One', 'Three'] },
    { label: 'Move down', from: 'Two', order: ['One', 'Three', 'Two'] },
    { label: 'Move down', from: 'One', order: ['Two', 'One', 'Three'] },
  ])(
    'should_swap_with_the_neighbour_when_$from_takes_$label',
    async ({ label, from, order }) => {
      groups = [group('One'), group('Two'), group('Three')];
      commands.moveGroup.mockImplementation(
        async (id: string, beforeId: string | null) => {
          const moved = groups.find((item) => item.id === id)!;
          const rest = groups.filter((item) => item !== moved);
          const at = rest.findIndex((item) => item.id === beforeId);
          rest.splice(at < 0 ? rest.length : at, 0, moved);
          groups = rest;
          return null;
        },
      );
      const { container } = show();
      await waitUntil(() => expect(headers(container)).toHaveLength(4));

      await chooseInMenu(
        byLabel(container, `Actions for group ${from}`),
        label,
      );

      await waitUntil(() =>
        expect(headers(container)).toEqual([
          ...order.map((name) => `${name}0`),
          'Others4',
        ]),
      );
    },
  );

  it.each([
    { name: 'the_group_is_first', from: 'One', off: ['Move up'], query: '' },
    { name: 'the_group_is_last', from: 'Two', off: ['Move down'], query: '' },
    {
      name: 'searching',
      from: 'Two',
      off: ['Move up', 'Move down'],
      query: 'a',
    },
  ])('should_turn_moves_off_when_$name', async ({ from, off, query }) => {
    groups = [group('One', 'alpha'), group('Two', 'beta')];
    const { container } = show();
    await waitUntil(() => expect(headers(container)).toHaveLength(3));
    setSearchQuery(query);
    flush();

    press(byLabel(container, `Actions for group ${from}`), 'Enter');
    await waitUntil(() =>
      expect(menuItem('menuitem', 'Move up')).toBeDefined(),
    );

    for (const label of ['Move up', 'Move down']) {
      expect(
        menuItem('menuitem', label)!.getAttribute('aria-disabled') === 'true',
      ).toBe(off.includes(label));
    }
  });
});
