import { describe, expect, it, vi } from 'vitest';

import type { Instance } from '@/features/instance';
import type * as Ipc from '@/platform/ipc';

import { getSeedFromId } from '@/features/world';
import { deferredCalls, setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({ editIcon: vi.fn() }));

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    instanceCommands: { ...original.instanceCommands, ...commands },
  };
});

// It has a test of its own, and needs the running instances.
vi.mock('../RemoveInstanceGroup', () => ({ RemoveInstanceGroup: () => null }));

import { GeneralTab } from '../GeneralTab';

const queryTest = setupQueryTest();
const editIcon = deferredCalls(commands.editIcon);

const press = (element: Element, type: string) =>
  element.dispatchEvent(new MouseEvent(type, { bubbles: true, button: 0 }));

const openIconMenu = async (instance: Partial<Instance>) => {
  const { container } = queryTest.mount(() => (
    <GeneralTab instance={instance as Instance} editInstance={vi.fn()} />
  ));

  press(container.querySelector('[aria-haspopup="true"]')!, 'pointerdown');
  await waitUntil(() =>
    expect(document.querySelector('[role="menuitem"]')).not.toBeNull(),
  );
};

const menuItem = (name: string) =>
  [...document.querySelectorAll('[role="menuitem"]')].find(
    (element) => element.textContent?.trim() === name,
  );

describe('GeneralTab', () => {
  it('should_store_another_cube_when_it_is_asked_for', async () => {
    // Zero is a number like any other: it is not taken for "none".
    await openIconMenu({ id: 'i1', iconPath: null, cubeSeed: 0 });
    const ask = () => press(menuItem('Another cube')!, 'pointerup');

    ask();
    // Refused while the first one is being stored.
    ask();

    await vi.waitFor(() => expect(editIcon.count).toBe(1));
    const [sent] = commands.editIcon.mock.calls[0]!;

    expect(sent).toEqual({ instanceId: 'i1', cubeSeed: expect.any(Number) });
    expect(sent.cubeSeed).not.toBe(getSeedFromId('i1'));
    // The menu stays open for the next one.
    await editIcon.answer(0, undefined);
    await vi.waitFor(() => {
      ask();
      expect(editIcon.count).toBe(2);
    });
  });

  it('should_focus_the_picture_button_when_its_menu_is_escaped', async () => {
    await openIconMenu({ id: 'i1', iconPath: null });
    const button = document.querySelector('[aria-haspopup="true"]');

    menuItem('Another cube')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );

    await waitUntil(() => {
      expect(document.querySelector('[role="menuitem"]')).toBeNull();
      expect(document.activeElement).toBe(button);
    });
  });

  it('should_offer_no_other_cube_when_the_instance_has_a_picture', async () => {
    await openIconMenu({ id: 'i1', iconPath: '/pictures/a.png' });

    expect(menuItem('Remove picture')).toBeDefined();
    expect(menuItem('Another cube')).toBeUndefined();
  });

  it('should_show_the_saved_name_again_when_the_rename_fails', async () => {
    const failure = new Error('core refused');
    const editInstance = vi.fn(() => Promise.reject(failure));
    const instance = { id: 'i1', name: 'Survival', iconPath: null };

    const { container } = queryTest.mount(() => (
      <GeneralTab instance={instance as Instance} editInstance={editInstance} />
    ));
    const name = container.querySelector<HTMLInputElement>('input')!;

    await waitUntil(() => expect(name.value).toBe('Survival'));

    name.value = 'Creative';
    name.dispatchEvent(new InputEvent('input', { bubbles: true }));
    name.dispatchEvent(new FocusEvent('blur'));

    await vi.waitFor(() =>
      expect(editInstance).toHaveBeenCalledWith({
        id: 'i1',
        edit: expect.objectContaining({ name: 'Creative' }),
      }),
    );
    await waitUntil(() => expect(name.value).toBe('Survival'));
  });
});
