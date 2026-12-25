import { focusManager } from '@tanstack/solid-query';
import { createRoot, createSignal, flush, type Owner, Show } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import { createRootUnder } from '@/shared/utils';
import { deferredCalls, setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

import type { UpdateStatus } from '../../model/update';

const checkForUpdates = vi.hoisted(() =>
  vi.fn<() => Promise<UpdateStatus | null>>(),
);
const shown = vi.hoisted(() => vi.fn());

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    updateCommands: { ...original.updateCommands, checkForUpdates },
  };
});
vi.mock('../../ui/showUpdateAvailable', () => ({
  showUpdateAvailable: shown,
}));

import { updateKeys } from '../../api/updateQueryKeys';
import {
  UPDATE_NOTIFICATION_STYLE_KEY,
  UpdateNotificationStyle,
  useUpdateNotificationStyle,
  type UpdateNotificationStyleContextValue,
} from '../../model/updateNotificationStyle';
import { UpdateNotificationStyleProvider } from '../../ui/UpdateNotificationStyleProvider';
import { useAvailableUpdate } from '../useAvailableUpdate';
import { useUpdateSync } from '../useUpdateSync';

const calls = deferredCalls(checkForUpdates);
const { answer, fail } = calls;
const queryTest = setupQueryTest();
const { state } = queryTest;

const UPDATE: UpdateStatus = { version: '2.0.0', date: null, body: null };

afterEach(() => {
  shown.mockReset();
  localStorage.clear();
});

let available: ReturnType<typeof useAvailableUpdate> | undefined;
const [isOpen, setIsOpen] = createRoot(() => createSignal(true));

// `isOpen` stands for a part of the app that opens and shows the update (the settings with their
// badge): while a check runs, opening it must not wait for the answer.
const Indicator = () => {
  available = useAvailableUpdate();

  return (
    <Show when={isOpen()} fallback='closed'>
      {String(available.isUpdateAvailable())}
    </Show>
  );
};

const mountIndicator = () => {
  setIsOpen(true);
  flush();

  return queryTest.mount(() => <Indicator />);
};

describe('useAvailableUpdate', () => {
  it('should_report_no_update_without_waiting_when_the_check_has_not_answered', async () => {
    const { container } = mountIndicator();

    expect(container.textContent).toBe('false');
    expect(available!.update.isFetched).toBe(false);

    await answer(0, UPDATE);
    await waitUntil(() => expect(container.textContent).toBe('true'));

    expect(state.outerFallbackShown).toBe(false);
    expect(state.outerErrorShown).toBe(false);
    expect(state.diagnostics).toEqual([]);
  });

  it('should_report_no_update_without_throwing_when_the_first_check_fails', async () => {
    const { container } = mountIndicator();

    await fail(0);
    await waitUntil(() => expect(available!.update.isError).toBe(true));

    expect(container.textContent).toBe('false');
    expect(state.outerErrorShown).toBe(false);

    void available!.update.refetch();
    await answer(1, UPDATE);
    await waitUntil(() => expect(container.textContent).toBe('true'));
  });

  it('should_not_hold_what_opens_when_the_check_runs_again', async () => {
    const { client, container } = mountIndicator();

    await answer(0, UPDATE);
    await waitUntil(() => expect(container.textContent).toBe('true'));
    setIsOpen(false);
    flush();

    void client.invalidateQueries({ queryKey: updateKeys.check() });
    await vi.waitFor(() => expect(calls.count).toBe(2));
    await waitUntil(() => expect(available!.isFetching()).toBe(true));
    setIsOpen(true);
    flush();

    expect(container.textContent).toBe('true');

    await answer(1, null);
    await waitUntil(() => expect(container.textContent).toBe('false'));
    expect(state.outerFallbackShown).toBe(false);
  });

  it('should_check_again_every_three_hours_when_the_window_is_in_the_background', async () => {
    vi.useFakeTimers();
    focusManager.setFocused(false);

    try {
      const { container } = mountIndicator();

      await answer(0, null);
      await vi.advanceTimersByTimeAsync(3 * 60 * 60 * 1000);
      await answer(1, UPDATE);

      await waitUntil(() => expect(container.textContent).toBe('true'));
    } finally {
      focusManager.setFocused(undefined);
      vi.useRealTimers();
    }
  });
});

describe('useUpdateSync', () => {
  it('should_show_the_toast_with_the_update_when_switched_on_while_the_check_runs_again', async () => {
    localStorage.setItem(
      UPDATE_NOTIFICATION_STYLE_KEY,
      JSON.stringify(UpdateNotificationStyle.Banner),
    );
    setIsOpen(true);
    flush();
    let style: UpdateNotificationStyleContextValue | undefined;

    const Sync = () => {
      style = useUpdateNotificationStyle();
      useUpdateSync();

      return null;
    };

    // The toast renders the version it is given, as the real one does.
    let toast: HTMLElement | undefined;

    shown.mockImplementation((update: UpdateStatus, owner: Owner | null) => {
      toast = createRootUnder(
        owner,
        () => (<span>{update.version}</span>) as HTMLElement,
      );
    });

    const { client, container } = queryTest.mount(() => (
      <UpdateNotificationStyleProvider>
        <Sync />
        <Indicator />
      </UpdateNotificationStyleProvider>
    ));

    await answer(0, UPDATE);
    await waitUntil(() => expect(container.textContent).toBe('true'));

    void client.invalidateQueries({ queryKey: updateKeys.check() });
    await vi.waitFor(() => expect(calls.count).toBe(2));
    await waitUntil(() => expect(available!.isFetching()).toBe(true));
    style![1](UpdateNotificationStyle.Toast);
    flush();

    expect(shown).toHaveBeenCalledTimes(1);
    expect(toast!.textContent).toBe('2.0.0');
    expect(state.outerErrorShown).toBe(false);
    expect(state.diagnostics).toEqual([]);

    await answer(1, UPDATE);
  });
});
