import { createEffect, createSignal, flush, getOwner } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';
import type { ShowToastParams } from '@/shared/ui-kit';

import { button } from '@/test/dom';
import { deferredCalls, setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

const gamesCarryOnUpdate = vi.hoisted(() => vi.fn<() => Promise<boolean>>());
const toast = vi.hoisted(() => ({
  show: vi.fn<(params: ShowToastParams) => number>(() => 1),
}));

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    updateCommands: { ...original.updateCommands, gamesCarryOnUpdate },
  };
});
vi.mock('@/features/instance', async (importActual) => ({
  ...(await importActual<Record<string, unknown>>()),
  useInstances: () => ({ data: () => [{ id: 'a', name: 'Alpha' }] }),
}));
vi.mock('@/features/settings', () => ({
  SettingsTab: { Update: 'update' },
  useSettingsSearchParams: () => ({ open: vi.fn() }),
}));
vi.mock('@/shared/ui-kit', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  showToast: toast.show,
  closeToast: vi.fn(),
}));
vi.mock('../RunningGamesHint', () => ({ RunningGamesHint: () => null }));
vi.mock('../UpdateAndRestartWarningDialog', () => ({
  UpdateAndRestartWarningDialog: () => null,
}));

import { RunningInstancesContext } from '@/features/instance';
import { runningInstancesValue } from '@/test/runningInstances';

import { showUpdateAvailable } from '../showUpdateAvailable';

const calls = deferredCalls(gamesCarryOnUpdate);
const { answer } = calls;
const queryTest = setupQueryTest();
const { state } = queryTest;

const status = { version: '2.0.0', date: null, body: null };

describe('showUpdateAvailable with the running games', () => {
  it('should_enable_the_update_button_once_the_running_game_is_known_to_carry_on', async () => {
    const value = runningInstancesValue({
      instances: { a: { isLoading: false, isRunning: true } },
    });
    const [isDue, setIsDue] = createSignal(false);

    // Shown from an effect under the app, as the update sync does.
    const Host = () => {
      const owner = getOwner();

      createEffect(isDue, (due) => {
        if (due) {
          showUpdateAvailable(status, owner);
        }
      });

      return null;
    };

    queryTest.mount(() => (
      <RunningInstancesContext value={value}>
        <Host />
      </RunningInstancesContext>
    ));
    setIsDue(true);
    flush();

    expect(toast.show).toHaveBeenCalledTimes(1);

    const update = button(
      toast.show.mock.calls[0]![0].description as HTMLElement,
      'Update',
    )!;

    expect(update.disabled).toBe(true);

    await answer(0, true);
    await waitUntil(() => expect(update.disabled).toBe(false));

    expect(state.outerErrorShown).toBe(false);
    expect(state.diagnostics).toEqual([]);
  });
});
