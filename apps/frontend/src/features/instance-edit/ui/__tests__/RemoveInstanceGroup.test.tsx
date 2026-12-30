import { QueryClient, QueryClientProvider } from '@tanstack/solid-query';
import { flush } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Instance } from '@/features/instance';

import { renderWithLanguage } from '@/test/renderWithLanguage';
import { waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({
  remove: vi.fn(),
  list: vi.fn(() => Promise.resolve([])),
  listLaunching: vi.fn(() => Promise.resolve([])),
}));

const backend = vi.hoisted(() => ({
  process: undefined as ((update: unknown) => void) | undefined,
}));

vi.mock('@/platform/ipc', () => ({
  authCommands: {},
  instanceCommands: commands,
  instanceEvents: {},
  applicationCommands: {},
  pluginsCommands: {},
  importersCommands: {},
  useSnapshotListener: () => {},
}));

vi.mock('@/features/process', () => ({
  listRunningProcesses: () => Promise.resolve([]),
  useRunningProcessesListener: (callback: (update: unknown) => void) => {
    backend.process = callback;
  },
}));

import { RunningInstancesProvider } from '@/features/instance';

import { RemoveInstanceGroup } from '../RemoveInstanceGroup';

const INSTANCE = {
  id: 'a',
  name: 'Sky pack',
  installStage: 'installed',
} as Instance;

const mount = (instance: Instance = INSTANCE) =>
  renderWithLanguage(() => (
    <QueryClientProvider client={new QueryClient()}>
      <RunningInstancesProvider>
        <RemoveInstanceGroup instance={instance} />
      </RunningInstancesProvider>
    </QueryClientProvider>
  ));

const buttons = (name: string) =>
  [...document.querySelectorAll('button')].filter(
    (element) => element.textContent.trim() === name,
  );

const trigger = () => buttons('Remove')[0]!;

const dialog = () => document.querySelector('[role="dialog"]');

beforeEach(() => {
  commands.remove.mockReset().mockReturnValue(new Promise(() => {}));
});

describe('RemoveInstanceGroup', () => {
  it('should_ask_first_and_remove_once_confirmed', async () => {
    const { host } = mount();

    trigger().click();
    await waitUntil(() => expect(dialog()?.textContent).toContain('Sky pack'));
    expect(commands.remove).not.toHaveBeenCalled();

    buttons('Remove')
      .find((element) => dialog()!.contains(element))!
      .click();

    await waitUntil(() => expect(commands.remove.mock.calls).toEqual([['a']]));
    await waitUntil(() =>
      expect(host.textContent).toContain('The instance is being removed.'),
    );
    expect(trigger().disabled).toBe(true);
    // A removal may take long, and the question does not wait for its end.
    await waitUntil(() => expect(dialog()).toBeNull());
  });

  it('should_be_off_and_say_why_while_the_game_runs', () => {
    const { host } = mount();

    backend.process!({ instanceId: 'a', processId: 'p', isRunning: true });
    flush();

    expect(trigger().disabled).toBe(true);
    expect(host.textContent).toContain('Stop the game first.');
  });

  it('should_offer_the_removal_during_an_install', () => {
    mount({ ...INSTANCE, installStage: 'pack_installing' });

    expect(trigger().disabled).toBe(false);
  });
});
