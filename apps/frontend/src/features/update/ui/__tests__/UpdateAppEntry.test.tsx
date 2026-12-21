import { describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import type { UpdateStatus } from '../../model/update';

import {
  deferredCalls,
  setupQueryHarness,
} from '../../../../test/queryBoundaryHarness';
import { waitForText } from '../../../../test/waitUntil';

const checkForUpdates = vi.hoisted(() =>
  vi.fn<() => Promise<UpdateStatus | null>>(),
);
const errors = vi.hoisted(() => ({ showError: vi.fn() }));

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    updateCommands: { ...original.updateCommands, checkForUpdates },
  };
});
vi.mock('@/features/errors', () => errors);
vi.mock('../../lib/useRunningGames', () => ({
  useRunningGames: () => ({
    names: () => [],
    isRunning: () => false,
    keepsGames: () => false,
    isBlocked: () => false,
  }),
}));

import { UpdateAppEntry } from '../UpdateAppEntry';

const calls = deferredCalls(checkForUpdates);
const { answer, fail } = calls;
const harness = setupQueryHarness();
const { state } = harness;

const button = (container: HTMLElement, label: string) =>
  [...container.querySelectorAll('button')].find(
    (candidate) => candidate.textContent === label,
  )!;

describe('UpdateAppEntry', () => {
  it('should_say_what_the_check_found_and_show_why_a_check_again_failed', async () => {
    const { container } = harness.mount(() => <UpdateAppEntry />);

    expect(container.textContent).toContain('Checking for updates…');

    await fail(0);
    await waitForText(container, 'Could not check for updates');

    button(container, 'Check for updates').click();
    await fail(1);
    await vi.waitFor(() =>
      expect(errors.showError).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Failed to check updates' }),
      ),
    );

    button(container, 'Check for updates').click();
    await answer(2, { version: '2.0.0', date: null, body: null });
    await waitForText(container, 'Version: 2.0.0');

    expect(button(container, 'Update and restart')).toBeDefined();
    expect(state.outerErrorShown).toBe(false);
    expect(state.outerFallbackShown).toBe(false);
  });
});
