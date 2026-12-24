import { describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import { deferredCalls, setupQueryTest } from '@/test/queryTest';
import { waitForText } from '@/test/waitUntil';

import type { UpdateStatus } from '../../model/update';

const checkForUpdates = vi.hoisted(() =>
  vi.fn<() => Promise<UpdateStatus | null>>(),
);
const errors = vi.hoisted(() => ({ showError: vi.fn() }));
// An install that never ends.
const installUpdate = vi.hoisted(() =>
  vi.fn(() => new Promise<void>(() => {})),
);

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    updateCommands: {
      ...original.updateCommands,
      checkForUpdates,
      installUpdate,
    },
  };
});
vi.mock('@/features/errors', () => errors);
const logError = vi.hoisted(() => vi.fn());
vi.mock('@/shared/log', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  logError,
}));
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
const queryTest = setupQueryTest();
const { state } = queryTest;

const button = (container: HTMLElement, label: string) =>
  [...container.querySelectorAll('button')].find(
    (candidate) => candidate.textContent === label,
  )!;

describe('UpdateAppEntry', () => {
  it('should_say_what_the_check_found_and_show_why_a_check_again_failed', async () => {
    const { container } = queryTest.mount(() => <UpdateAppEntry />);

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
    // A query, so the query client logs nothing for it. The first check, which nobody asked
    // for, leaves no record.
    expect(logError).toHaveBeenCalledExactlyOnceWith(
      'Failed to check for updates:',
      expect.anything(),
    );

    button(container, 'Check for updates').click();
    await answer(2, { version: '2.0.0', date: null, body: null });
    await waitForText(container, 'Version: 2.0.0');

    expect(button(container, 'Update and restart')).toBeDefined();
    expect(state.outerErrorShown).toBe(false);
    expect(state.outerFallbackShown).toBe(false);
  });

  it('should_close_the_confirmation_while_the_install_still_runs', async () => {
    const { container } = queryTest.mount(() => <UpdateAppEntry />);
    const dialog = () => document.querySelector('[role="dialog"]');

    await answer(0, { version: '2.0.0', date: null, body: null });
    await waitForText(container, 'Version: 2.0.0');

    button(container, 'Update and restart').click();
    await vi.waitFor(() => expect(dialog()).not.toBeNull());

    button(document.body, 'Ok').click();

    await vi.waitFor(() => expect(installUpdate).toHaveBeenCalled());
    await vi.waitFor(() => expect(dialog()).toBeNull());
  });
});
