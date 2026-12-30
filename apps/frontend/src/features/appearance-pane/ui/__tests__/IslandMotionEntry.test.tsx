import { afterEach, describe, expect, it, vi } from 'vitest';

import type * as World from '@/features/world';

import { ColorModeProvider, ThemeProvider } from '@/features/appearance';
import { renderWithLanguage } from '@/test/renderWithLanguage';
import { chooseOption } from '@/test/select';
import { waitUntil } from '@/test/waitUntil';

import { IslandMotionEntry } from '../IslandMotionEntry';

const pace = vi.hoisted(() => ({
  isStopped: (): boolean => false,
  setStopped: (_isStopped: boolean): void => {},
}));

vi.mock('@/features/world', async (importOriginal) => {
  const { createRoot, createSignal } = await import('solid-js');
  const [isStopped, setStopped] = createRoot(() => createSignal(false));
  Object.assign(pace, { isStopped, setStopped });

  return {
    ...(await importOriginal<typeof World>()),
    isGpuMissing: () => true,
    isIslandStopped: isStopped,
    retryIsland: () => setStopped(false),
  };
});

vi.mock('@tauri-apps/api/window', () => ({
  getCurrentWindow: () => ({ setTheme: () => Promise.resolve() }),
}));

const mount = () =>
  renderWithLanguage(() => (
    <ColorModeProvider>
      <ThemeProvider>
        <IslandMotionEntry />
      </ThemeProvider>
    </ColorModeProvider>
  ));

const select = (container: HTMLElement) =>
  container.querySelector<HTMLButtonElement>(
    'button[aria-haspopup="listbox"]',
  )!;

describe('IslandMotionEntry without a GPU', () => {
  afterEach(() => localStorage.clear());

  it('should_show_off_until_a_motion_is_chosen_and_keep_the_choice', async () => {
    const { host } = mount();

    expect(select(host).textContent).toBe('Off');
    expect(host.textContent).toContain('off by default');

    select(host).click();
    await chooseOption(select(host), 'Full');

    await waitUntil(() => expect(select(host).textContent).toBe('Full'));
    expect(host.textContent).not.toContain('off by default');
    expect(host.textContent).toContain('No graphics card found');

    // As after a restart: the choice is read back from the storage.
    expect(select(mount().host).textContent).toBe('Full');
  });

  it('should_say_that_the_island_was_stopped_in_place_of_the_load_until_a_new_choice', async () => {
    const { host } = mount();

    select(host).click();
    await chooseOption(select(host), 'Full');
    await waitUntil(() =>
      expect(host.textContent).toContain('No graphics card found'),
    );
    expect(host.textContent).not.toContain('The island is stopped');

    pace.setStopped(true);

    await waitUntil(() =>
      expect(host.textContent).toContain('The island is stopped'),
    );
    expect(host.textContent).not.toContain('No graphics card found');

    select(host).click();
    await chooseOption(select(host), 'Only on instance change');

    await waitUntil(() =>
      expect(host.textContent).toContain('No graphics card found'),
    );
    expect(host.textContent).not.toContain('The island is stopped');
  });
});
