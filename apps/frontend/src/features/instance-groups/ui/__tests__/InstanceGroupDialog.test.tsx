import { createStore, flush } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { button } from '@/test/dom';
import { setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({
  list: vi.fn(),
  listBroken: vi.fn(),
  createGroup: vi.fn(),
  editGroup: vi.fn(),
}));

vi.mock('@/platform/ipc', () => ({ instanceCommands: commands }));

import {
  InstanceGroupDialog,
  type InstanceGroupDialogProps,
} from '../InstanceGroupDialog';

const { mount } = setupQueryTest();

beforeEach(() => {
  commands.list
    .mockReset()
    .mockResolvedValue(
      ['alpha', 'beta'].map((id) => ({ id, name: id, timePlayed: '0' })),
    );
  commands.listBroken
    .mockReset()
    .mockResolvedValue([{ id: 'broken', reason: {} }]);
  commands.createGroup.mockReset().mockResolvedValue('new');
  commands.editGroup.mockReset().mockResolvedValue(null);
});

const GROUP = { id: 'main', name: 'Main', instanceIds: ['alpha', 'broken'] };

const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]')!;

const options = () => [
  ...dialog().querySelectorAll<HTMLInputElement>('input[type="checkbox"]'),
];

const labels = () =>
  options().map((option) => option.parentElement!.textContent);

const open = async (props: InstanceGroupDialogProps, count: number) => {
  const onOpenChange = vi.fn();
  mount(() => (
    <InstanceGroupDialog {...props} open onOpenChange={onOpenChange} />
  ));
  await waitUntil(() => expect(options()).toHaveLength(count));

  return onOpenChange;
};

const type = (name: string) => {
  const input = dialog().querySelector<HTMLInputElement>('input[type="text"]')!;
  input.value = name;
  input.dispatchEvent(new InputEvent('input', { bubbles: true }));
  flush();
};

describe('InstanceGroupDialog', () => {
  it('should_create_with_the_checked_instance_when_one_is_given', async () => {
    const onOpenChange = await open({ initialInstanceIds: ['beta'] }, 2);

    // A damaged one is not offered to a new group.
    expect(labels()).toEqual(['alpha', 'beta']);

    type('  Main  ');
    button(dialog(), 'Create')!.click();

    await waitUntil(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(commands.createGroup).toHaveBeenCalledWith('Main', ['beta']);
  });

  it('should_send_the_difference_when_a_group_is_edited', async () => {
    // As the app hands it over: the props of a shown dialog are kept in a store.
    // Only the proxy of the store is wanted, nothing is written.
    // eslint-disable-next-line solid/reactivity
    const onOpenChange = await open({ group: createStore(GROUP)[0] }, 3);

    options()[0]!.click();
    options()[1]!.click();
    // The damaged member is there to be taken off.
    options()[2]!.click();
    flush();
    button(dialog(), 'Save')!.click();

    await waitUntil(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(commands.editGroup).toHaveBeenCalledWith('main', {
      addInstanceIds: ['beta'],
      removeInstanceIds: ['alpha', 'broken'],
    });
  });

  it('should_show_under_the_name_that_it_is_taken', async () => {
    commands.createGroup.mockRejectedValue({
      type: 'instance',
      payload: { code: 'GROUP_NAME_TAKEN', payload: { name: 'Main' } },
    });
    const onOpenChange = await open({}, 2);

    type('Main');
    button(dialog(), 'Create')!.click();

    await waitUntil(() =>
      expect(
        dialog()
          .querySelector('input[type="text"]')!
          .getAttribute('aria-invalid'),
      ).toBe('true'),
    );
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('should_send_nothing_when_the_name_is_empty', async () => {
    await open({}, 2);

    type('   ');
    button(dialog(), 'Create')!.click();

    await waitUntil(() =>
      expect(dialog().textContent).toContain('Enter a name'),
    );
    expect(commands.createGroup).not.toHaveBeenCalled();
  });
});
