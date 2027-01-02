import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as InstanceModule from '@/features/instance';

import { InstanceMenu, RunningInstancesContext } from '@/features/instance';
import { ContextMenuTrigger } from '@/shared/ui-kit';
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
}));
const navigate = vi.hoisted(() => vi.fn());

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  instanceCommands: commands,
}));

vi.mock('@solidjs/router', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useNavigate: () => navigate,
}));

vi.mock('@/features/instance', async (importOriginal) => ({
  ...(await importOriginal<typeof InstanceModule>()),
  // Its accounts and launch are not what is looked at.
  InstanceActionButton: () => <button data-play='' />,
  InstanceLaunchTextButton: () => <button data-play='' />,
}));

vi.mock('../../lib/useAddInstance', () => ({
  useAddInstance: () => ({ create: vi.fn(), openCatalog: vi.fn() }),
}));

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

// The newest is in the block at the top and not in the list.
const FIVE = [
  instance('alpha', '2026-05-01'),
  instance('beta', '2026-04-01'),
  instance('gamma', '2026-03-01'),
  instance('delta', '2026-02-01'),
  instance('omega', '2026-01-01'),
];

const DAMAGED = { id: 'wreck', reason: { kind: 'invalid', message: 'x' } };

let instances = FIVE;

const { mount, unmountAll } = setupQueryTest();

beforeEach(() => {
  Element.prototype.scrollIntoView = () => {};
  instances = FIVE;
  commands.list.mockImplementation(async () => instances);
  commands.listBroken.mockImplementation(async () => [DAMAGED]);
  commands.getPinned.mockImplementation(async () => null);
  commands.listGroups.mockImplementation(async () => []);
});

afterEach(() => {
  unmountAll();
  localStorage.clear();
  resetInstanceFilterSession();
  vi.clearAllMocks();
  settle();
});

const card = (container: HTMLElement, id: string) =>
  container.querySelector<HTMLButtonElement>(
    `button[data-select-place="card:${id}"]`,
  )!;

const show = async () => {
  const view = mount(() => (
    <RunningInstancesContext value={runningInstancesValue()}>
      <InstancesPanel />
    </RunningInstancesContext>
  ));

  await waitUntil(() => expect(card(view.container, 'beta')).not.toBeNull());

  return view;
};

const click = (element: Element, modifiers: MouseEventInit = {}) => {
  element.dispatchEvent(
    new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      ...modifiers,
    }),
  );
  flush();
};

const keyDown = (element: Element, init: KeyboardEventInit) => {
  const event = new KeyboardEvent('keydown', {
    bubbles: true,
    cancelable: true,
    ...init,
  });

  element.dispatchEvent(event);
  flush();

  return event;
};

const bar = (container: HTMLElement) =>
  container.querySelector<HTMLElement>(
    '[role="group"][aria-label="Selected instances"]',
  );

const summary = (container: HTMLElement) =>
  bar(container)?.querySelector('span')?.textContent;

const pressed = (container: HTMLElement) =>
  [...container.querySelectorAll('[aria-pressed="true"]')].map((element) =>
    element.getAttribute('data-select-place'),
  );

const heroCheckbox = (container: HTMLElement) =>
  container.querySelector<HTMLInputElement>('section input[type="checkbox"]')!;

const searchInput = (container: HTMLElement) =>
  container.querySelector<HTMLInputElement>('[role="search"] input')!;

const search = (query: string) => {
  setSearchQuery(query);
  flush();
};

const ctrlA = { code: 'KeyA', ctrlKey: true };

describe('selection of instances on the home page', () => {
  it('should_mark_and_not_open_when_a_card_is_pressed_while_selecting', async () => {
    const { container } = await show();

    click(card(container, 'beta'), { ctrlKey: true });
    click(card(container, 'gamma'));

    expect(navigate).not.toHaveBeenCalled();
    expect(pressed(container)).toEqual(['card:beta', 'card:gamma']);
    expect(card(container, 'delta').getAttribute('aria-pressed')).toBe('false');
    expect(summary(container)).toBe('Selected: 2');
    // Said in a live region too.
    expect(
      [...container.querySelectorAll('[role="status"]')].map(
        (status) => status.textContent,
      ),
    ).toContain('Selected: 2');
  });

  it('should_open_the_page_again_when_the_last_mark_is_taken_off', async () => {
    const { container } = await show();

    click(card(container, 'beta'), { ctrlKey: true });
    click(card(container, 'beta'));

    expect(bar(container)).toBeNull();
    expect(card(container, 'beta').hasAttribute('aria-pressed')).toBe(false);

    click(card(container, 'beta'));

    expect(navigate).toHaveBeenCalledOnce();
  });

  it('should_add_the_cards_between_when_pressed_with_shift', async () => {
    const { container } = await show();

    click(card(container, 'beta'), { ctrlKey: true });
    click(card(container, 'delta'), { shiftKey: true });

    expect(pressed(container)).toEqual([
      'card:beta',
      'card:gamma',
      'card:delta',
    ]);
  });

  it('should_start_no_range_at_a_press_of_an_ended_selection', async () => {
    const { container } = await show();

    click(card(container, 'beta'), { ctrlKey: true });
    keyDown(card(container, 'beta'), { key: 'Escape' });
    click(card(container, 'delta'), { shiftKey: true });

    expect(pressed(container)).toEqual(['card:delta']);

    // Ended by taking the last mark off too.
    click(card(container, 'delta'));
    click(card(container, 'beta'), { shiftKey: true });

    expect(pressed(container)).toEqual(['card:beta']);
  });

  it('should_add_a_range_when_the_checkbox_of_the_block_is_pressed_with_shift', async () => {
    const { container } = await show();

    click(card(container, 'gamma'), { ctrlKey: true });
    heroCheckbox(container)
      .closest('[data-select-mark]')!
      .dispatchEvent(
        new MouseEvent('pointerdown', { bubbles: true, shiftKey: true }),
      );
    click(heroCheckbox(container));

    expect(heroCheckbox(container).checked).toBe(true);
    expect(summary(container)).toBe('Selected: 3');

    // A range only adds.
    click(heroCheckbox(container));

    expect(heroCheckbox(container).checked).toBe(true);
    expect(summary(container)).toBe('Selected: 3');
  });

  it('should_toggle_once_when_ctrl_space_is_pressed_on_a_card', async () => {
    const { container } = await show();

    const event = keyDown(card(container, 'beta'), {
      code: 'Space',
      key: ' ',
      ctrlKey: true,
    });

    // The button is not to be pressed by the same key.
    expect(event.defaultPrevented).toBe(true);
    expect(pressed(container)).toEqual(['card:beta']);
  });

  it('should_select_all_but_damaged_ones_when_ctrl_a_is_pressed', async () => {
    const { container } = await show();

    expect(keyDown(document.body, ctrlA).defaultPrevented).toBe(true);

    // With the one of the block.
    expect(summary(container)).toBe('Selected: 5');
    expect(heroCheckbox(container).checked).toBe(true);
    expect(
      container
        .querySelector('[data-select-place="broken-card:wreck"]')!
        .getAttribute('aria-pressed'),
    ).toBe('false');
    expect(button(bar(container)!, 'Select all (5)')).toBeUndefined();
  });

  it('should_leave_ctrl_a_to_the_search_field_when_it_has_the_focus', async () => {
    const { container } = await show();

    expect(keyDown(searchInput(container), ctrlA).defaultPrevented).toBe(false);
    expect(bar(container)).toBeNull();
  });

  it('should_end_the_selection_before_it_clears_the_search_on_escape', async () => {
    const { container } = await show();

    search('a');
    click(card(container, 'alpha'), { ctrlKey: true });
    keyDown(card(container, 'alpha'), { key: 'Escape' });

    expect(bar(container)).toBeNull();
    expect(searchInput(container).value).toBe('a');

    keyDown(card(container, 'alpha'), { key: 'Escape' });

    expect(searchInput(container).value).toBe('');
  });

  it('should_remember_and_not_count_the_marks_when_search_hides_them', async () => {
    const { container } = await show();

    click(card(container, 'beta'), { ctrlKey: true });
    click(card(container, 'gamma'));
    search('beta');

    expect(summary(container)).toBe('Selected: 1 · hidden: 1');

    search('');

    expect(summary(container)).toBe('Selected: 2');
  });

  it('should_not_take_the_block_when_the_search_has_not_found_it', async () => {
    const { container } = await show();

    search('beta');
    keyDown(document.body, ctrlA);

    expect(summary(container)).toBe('Selected: 1');
    expect(heroCheckbox(container)).toBeNull();
  });

  it('should_turn_the_buttons_of_the_block_off_while_selecting', async () => {
    const { container } = await show();
    const actions = () =>
      container.querySelector('section [data-play]')!.parentElement!
        .parentElement!;

    expect(actions().hasAttribute('inert')).toBe(false);

    click(heroCheckbox(container));

    expect(summary(container)).toBe('Selected: 1');
    expect(actions().hasAttribute('inert')).toBe(true);
    expect(
      card(container, 'beta')
        .parentElement!.querySelector('[data-play]')!
        .closest('[hidden]'),
    ).not.toBeNull();
  });

  it('should_offer_select_in_the_menu_of_a_card_until_something_is_selected', async () => {
    const { container } = await show();

    const openMenu = () => {
      card(container, 'beta').dispatchEvent(
        new MouseEvent('contextmenu', { bubbles: true, cancelable: true }),
      );
      flush();
    };

    const item = () =>
      [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
        (element) => element.textContent === 'Select',
      );

    openMenu();
    await waitUntil(() => expect(item()).toBeDefined());
    keyDown(item()!, { key: 'Enter' });

    await waitUntil(() => expect(pressed(container)).toEqual(['card:beta']));
    await waitUntil(() =>
      expect(document.querySelector('[role="menu"]')).toBeNull(),
    );

    openMenu();

    expect(document.querySelector('[role="menu"]')).toBeNull();
  });

  it('should_focus_a_marked_card_when_the_last_press_took_a_mark_off', async () => {
    const { container } = await show();

    click(card(container, 'beta'), { ctrlKey: true });
    click(card(container, 'gamma'));
    click(card(container, 'gamma'));
    const close = button(bar(container)!, 'Clear selection')!;
    close.focus();
    click(close);

    expect(document.activeElement).toBe(card(container, 'beta'));
  });

  it('should_have_no_select_in_the_menu_of_an_instance_outside_of_the_page', async () => {
    const { container } = mount(() => (
      <RunningInstancesContext value={runningInstancesValue()}>
        <InstanceMenu instance={FIVE[0] as never}>
          <ContextMenuTrigger as='button' data-testid='sidebar'>
            alpha
          </ContextMenuTrigger>
        </InstanceMenu>
      </RunningInstancesContext>
    ));

    container
      .querySelector('[data-testid="sidebar"]')!
      .dispatchEvent(
        new MouseEvent('contextmenu', { bubbles: true, cancelable: true }),
      );
    flush();

    await waitUntil(() =>
      expect(document.querySelector('[role="menuitem"]')).not.toBeNull(),
    );
    expect(document.querySelector('[role="menu"]')!.textContent).not.toContain(
      'Select',
    );
  });

  it('should_forget_an_instance_when_it_is_gone', async () => {
    const { container, client } = await show();

    click(card(container, 'beta'), { ctrlKey: true });
    click(card(container, 'gamma'));
    instances = FIVE.filter(({ id }) => id !== 'gamma');
    await client.invalidateQueries();

    await waitUntil(() => expect(summary(container)).toBe('Selected: 1'));
  });

  it('should_end_the_selection_when_few_instances_are_left', async () => {
    const { container, client } = await show();

    click(card(container, 'beta'), { ctrlKey: true });
    instances = FIVE.slice(0, 2);
    await client.invalidateQueries();

    await waitUntil(() => expect(bar(container)).toBeNull());
    expect(container.querySelector('[data-select-mark]')).toBeNull();
  });

  it('should_give_the_focus_back_to_the_card_when_closed_from_the_bar', async () => {
    const { container } = await show();

    click(card(container, 'beta'), { ctrlKey: true });
    const close = button(bar(container)!, 'Clear selection')!;
    close.focus();
    click(close);

    expect(bar(container)).toBeNull();
    expect(document.activeElement).toBe(card(container, 'beta'));
  });
});
