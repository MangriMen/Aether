import { QueryClient, QueryClientProvider } from '@tanstack/solid-query';
import { describe, expect, it, vi } from 'vitest';

import type { Instance } from '@/features/instance';

import { renderWithLanguage } from '@/test/renderWithLanguage';
import { waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({
  listLaunching: vi.fn(() => Promise.resolve([])),
  getDir: vi.fn(() => Promise.resolve('C:/instances/a')),
}));

vi.mock('@/platform/ipc', () => ({
  authCommands: {},
  instanceCommands: commands,
  instanceEvents: {},
  applicationCommands: {
    revealInExplorer: () => Promise.resolve(),
  },
  pluginsCommands: {},
  importersCommands: {},
  useSnapshotListener: () => {},
}));
vi.mock('@/features/process', () => ({
  listRunningProcesses: () => Promise.resolve([]),
  useRunningProcessesListener: () => {},
}));
vi.mock('@solidjs/router', () => ({ useNavigate: () => vi.fn() }));
vi.mock('../HeaderName', () => ({ HeaderName: () => null }));

import { RunningInstancesProvider } from '@/features/instance';

import { Header } from '../Header';

describe('Header', () => {
  it('should_offer_play_the_folder_and_the_settings_with_no_menu', async () => {
    // jsdom has no canvas for the island.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

    const { host } = renderWithLanguage(() => (
      <QueryClientProvider client={new QueryClient()}>
        <RunningInstancesProvider>
          <Header
            instance={
              {
                id: 'a',
                name: 'Sky pack',
                loader: 'fabric',
                gameVersion: '1.21.4',
                installStage: 'installed',
                timePlayed: 0,
              } as Instance
            }
          />
        </RunningInstancesProvider>
      </QueryClientProvider>
    ));

    const names = [...host.querySelectorAll('button')].map(
      (button) =>
        button.getAttribute('aria-label') ?? button.textContent.trim(),
    );

    expect(names).toEqual(['Play', 'Open folder', 'Settings']);

    host
      .querySelector<HTMLButtonElement>('[aria-label="Open folder"]')!
      .click();

    await waitUntil(() => expect(commands.getDir).toHaveBeenCalledWith('a'));
  });
});
