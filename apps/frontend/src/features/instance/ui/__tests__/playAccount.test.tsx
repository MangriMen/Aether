import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AccountDto } from '@/platform/bindings/auth';
import type * as Ipc from '@/platform/ipc';

import { AccountSelectButton } from '@/features/account';
import { button } from '@/test/dom';
import { setupQueryTest } from '@/test/queryTest';
import { runningInstancesValue } from '@/test/runningInstances';
import { letMutationsRun, waitUntil } from '@/test/waitUntil';

import type { Instance } from '../../model/instance';

import { RunningInstancesContext } from '../../model/runningInstancesContext';
import { InstanceActionButton } from '../InstanceActionButton';

const commands = vi.hoisted(() => ({
  listAccounts: vi.fn(),
  launch: vi.fn(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    authCommands: {
      ...original.authCommands,
      listAccounts: commands.listAccounts,
    },
    instanceCommands: {
      ...original.instanceCommands,
      launch: commands.launch,
    },
  };
});

const { mount } = setupQueryTest();

const INSTANCE = {
  id: 'a',
  name: 'Alpha',
  installStage: 'installed',
} as Instance;

const PLAYER: AccountDto = {
  id: 'id-alex',
  username: 'alex',
  accountType: 'offline',
  active: true,
};

const play = async (accounts: AccountDto[]) => {
  commands.listAccounts.mockResolvedValue(accounts);

  const { container } = mount(() => (
    <RunningInstancesContext value={runningInstancesValue()}>
      <InstanceActionButton instance={INSTANCE} />
      <AccountSelectButton />
    </RunningInstancesContext>
  ));
  const playButton = button(container, 'Play: Alpha')!;

  playButton.click();

  return { playButton };
};

const menu = () => document.querySelector<HTMLElement>('[role=dialog]');

beforeEach(() => {
  commands.listAccounts.mockReset();
  commands.launch.mockReset().mockResolvedValue(undefined);
});

describe('Play and the accounts', () => {
  it('should_open_the_accounts_menu_instead_of_launching_without_an_account', async () => {
    await play([]);

    await waitUntil(() =>
      expect(menu()?.textContent).toContain('To launch “Alpha”'),
    );
    await letMutationsRun();
    expect(commands.launch).not.toHaveBeenCalled();
  });

  it('should_launch_at_once_with_an_account', async () => {
    await play([PLAYER]);

    await waitUntil(() => expect(commands.launch.mock.calls).toEqual([['a']]));
    expect(menu()).toBeNull();
  });

  it('should_give_the_focus_back_to_play_when_the_menu_is_dismissed', async () => {
    const { playButton } = await play([]);

    await waitUntil(() =>
      expect(menu()?.contains(document.activeElement)).toBe(true),
    );
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );

    await waitUntil(() => expect(document.activeElement).toBe(playButton));
  });
});
