import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AppSettingsDto } from '@/platform/bindings/settings';
import type * as Ipc from '@/platform/ipc';

import {
  deferredCalls,
  newQueryClient,
  setupQueryTest,
} from '../../../../test/queryTest';

const commands = vi.hoisted(() => ({
  getAppSettings: vi.fn<() => Promise<AppSettingsDto>>(),
  editAppSettings: vi.fn<(...args: unknown[]) => Promise<void>>(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    settingsCommands: { ...original.settingsCommands, ...commands },
  };
});

vi.mock('@kobalte/core/color-mode', () => ({
  useColorMode: () => ({ colorMode: () => 'dark' }),
}));

vi.mock('../../model/themeContext', () => ({
  useThemeContext: () => [{ rawTheme: 'dark' }],
}));

import { useMicaUpdateListener } from '../useMicaUpdateListener';

const calls = deferredCalls(commands.getAppSettings);
const queryTest = setupQueryTest();
const { state } = queryTest;

const settings = (windowEffect: AppSettingsDto['windowEffect']) => ({
  actionOnInstanceLaunch: 'nothing' as const,
  isActualTransparent: true,
  transparent: true,
  windowEffect,
});

const Listener = () => {
  useMicaUpdateListener();

  return null;
};

// As in the app: the listener sits above every boundary but the root one.
const mount = () =>
  queryTest.mount(() => <Listener />, newQueryClient({ staleTime: 60_000 }));

/** Past the listener's debounce, with the query's notifications on the way. */
const passDebounce = async () => {
  flush();
  await vi.advanceTimersByTimeAsync(100);
  flush();
};

const edits = () => commands.editAppSettings.mock.calls.map((call) => call[0]);

const expectNothingLeaked = () => {
  expect(state.diagnostics).toEqual([]);
  expect(state.outerFallbackShown).toBe(false);
  expect(state.outerErrorShown).toBe(false);
};

beforeEach(() => {
  vi.useFakeTimers();
  commands.editAppSettings.mockReset();
  commands.editAppSettings.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('useMicaUpdateListener', () => {
  it('should_not_change_the_window_effect_when_it_already_matches_the_theme', async () => {
    mount();

    await calls.answer(0, settings('mica_dark'));
    await passDebounce();

    expect(edits()).toEqual([]);
    expectNothingLeaked();
  });

  it('should_match_the_window_effect_to_the_theme_once_and_stop_when_it_comes_back_equal', async () => {
    mount();

    await calls.answer(0, settings('mica_light'));
    await passDebounce();

    // No per-call callbacks: the hook's options log a failure.
    expect(edits()).toEqual([{ windowEffect: 'mica_dark' }]);

    // The edit is fetched again and now matches.
    await calls.answer(1, settings('mica_dark'));
    await passDebounce();

    expect(edits()).toHaveLength(1);
    expectNothingLeaked();
  });

  it('should_wait_for_the_settings_and_match_them_when_they_answer_after_the_debounce', async () => {
    mount();

    await passDebounce();

    expect(calls.count).toBe(1);
    expect(edits()).toEqual([]);
    expectNothingLeaked();

    await calls.answer(0, settings('mica_light'));
    await passDebounce();

    expect(edits()).toEqual([{ windowEffect: 'mica_dark' }]);
    expectNothingLeaked();
  });

  it('should_leave_the_window_effect_alone_when_the_settings_fail_to_load', async () => {
    mount();

    await calls.fail(0);
    await passDebounce();

    expect(edits()).toEqual([]);
    expectNothingLeaked();
  });
});
