import { createRouter, memoryHistory } from '@solidjs/router';
import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GlobalDialogRenderer, useGlobalDialog } from '@/shared/dialogs';
import { button } from '@/test/dom';
import { setupQueryTest } from '@/test/queryTest';
import { settle } from '@/test/settle';
import { waitUntil } from '@/test/waitUntil';

type Group = { id: string; name: string; instanceIds: string[] };

const commands = vi.hoisted(() => ({
  list: vi.fn(),
  listBroken: vi.fn(),
  listLaunching: vi.fn(),
  getPinned: vi.fn(),
  listGroups: vi.fn(),
  editGroup: vi.fn(),
  createGroup: vi.fn(),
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

const DAMAGED = { id: 'wreck', reason: { kind: 'invalid', message: 'x' } };

/** What the core would keep. */
let groups: Group[] = [];

const { mount, unmountAll } = setupQueryTest();

beforeEach(() => {
  // jsdom has no scrolling; a menu calls it on its trigger. Nor a canvas to measure a name with.
  Element.prototype.scrollIntoView = () => {};
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  groups = [{ id: 'one', name: 'One', instanceIds: ['alpha'] }];
  commands.list.mockImplementation(async () => FOUR);
  commands.listBroken.mockImplementation(async () => [DAMAGED]);
  commands.listLaunching.mockImplementation(async () => []);
  commands.getPinned.mockImplementation(async () => null);
  commands.listGroups.mockImplementation(async () => structuredClone(groups));
  commands.editGroup.mockImplementation(async () => null);
  commands.createGroup.mockImplementation(
    async (name: string, instanceIds: string[]) => {
      groups.push({ id: name, name, instanceIds });
      return name;
    },
  );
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

const card = (container: HTMLElement, id: string) =>
  container.querySelector<HTMLButtonElement>(
    `[data-card-slot] [data-flight-scope="${id}"] [data-arrow-nav-item]`,
  )!;

const damagedCard = (container: HTMLElement) =>
  container.querySelector<HTMLElement>(
    '[data-select-place="broken-card:wreck"]',
  )!;

const show = async () => {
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

  await waitUntil(() => {
    expect(card(view.container, 'beta')).not.toBeNull();
    expect(
      view.container.querySelector('[data-select-place="broken-card:wreck"]'),
    ).not.toBeNull();
  });

  return view;
};

const press = (element: Element, init: MouseEventInit | KeyboardEventInit) => {
  element.dispatchEvent(
    'key' in init
      ? new KeyboardEvent('keydown', {
          bubbles: true,
          cancelable: true,
          ...init,
        })
      : new MouseEvent('click', {
          bubbles: true,
          cancelable: true,
          ...init,
        }),
  );
  flush();
};

const bar = (container: HTMLElement) =>
  container.querySelector<HTMLElement>(
    '[role="group"][aria-label="Selected instances"]',
  );

/** Marks beta, gamma and the damaged one. */
const select = (container: HTMLElement) => {
  press(card(container, 'beta'), { ctrlKey: true });
  press(card(container, 'gamma'), {});
  press(
    container.querySelector('[data-select-place="broken-card:wreck"]')!,
    {},
  );
};

const menuItem = (label: string) =>
  [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
    (element) => element.textContent.trim() === label,
  );

const choose = async (container: HTMLElement, label: string) => {
  const trigger = button(bar(container)!, 'Add to group')!;

  trigger.focus();
  press(trigger, { key: 'Enter' });
  await waitUntil(() => expect(menuItem(label)).toBeDefined());
  press(menuItem(label)!, { key: 'Enter' });
};

const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');

describe('adding the selected instances to a group', () => {
  it('should_only_add_the_undamaged_ones_when_a_group_is_chosen', async () => {
    const { container } = await show();
    select(container);

    await choose(container, 'One');

    await waitUntil(() => expect(bar(container)).toBeNull());
    expect(commands.editGroup.mock.calls).toEqual([
      ['one', { addInstanceIds: ['beta', 'gamma'], removeInstanceIds: [] }],
    ]);
    // To the card of the last press.
    await waitUntil(() =>
      expect(document.activeElement).toBe(damagedCard(container)),
    );
  });

  it('should_end_the_selection_and_show_my_groups_when_a_new_one_is_saved', async () => {
    const { container } = await show();
    select(container);

    await choose(container, 'New group…');
    await waitUntil(() => expect(dialog()).not.toBeNull());

    const name =
      dialog()!.querySelector<HTMLInputElement>('input[type="text"]')!;
    name.value = 'Two';
    name.dispatchEvent(new InputEvent('input', { bubbles: true }));
    flush();
    await waitUntil(() =>
      expect(button(dialog()!, 'Create')!.disabled).toBe(false),
    );
    button(dialog()!, 'Create')!.click();

    await waitUntil(() => expect(bar(container)).toBeNull());
    expect(commands.createGroup.mock.calls).toEqual([
      ['Two', ['beta', 'gamma']],
    ]);
    expect(localStorage.getItem(ARRANGEMENT_STORAGE_KEY)).toContain(
      '"grouping":"custom"',
    );
    await waitUntil(() =>
      expect(document.activeElement).toBe(damagedCard(container)),
    );
  });

  it('should_keep_the_selection_when_the_group_is_not_saved', async () => {
    commands.editGroup.mockRejectedValue(new Error('no'));
    const { container } = await show();
    select(container);

    await choose(container, 'One');

    await waitUntil(() => expect(commands.editGroup).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(bar(container)!.textContent).toContain('Selected: 3');
  });
});
