import { flush } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AppSettingsDto } from '@/platform/bindings/settings';
import type * as Ipc from '@/platform/ipc';

import {
  deferredCalls,
  newQueryClient,
  setupQueryTest,
} from '../../../../test/queryTest';
import { waitUntil } from '../../../../test/waitUntil';

const mocks = vi.hoisted(() => ({
  setIsActualTransparent: vi.fn(),
  setTransparencyEnabled: vi.fn(),
}));

const commands = vi.hoisted(() => ({
  getAppSettings: vi.fn<() => Promise<AppSettingsDto>>(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    settingsCommands: { ...original.settingsCommands, ...commands },
  };
});

vi.mock('../../model/themeContext', () => ({
  useThemeContext: () => [{}, mocks],
}));

import { appSettingsCache, appSettingsQueries } from '@/features/settings';

import { useTransparencyUpdateListener } from '../useTransparencyUpdateListener';

const calls = deferredCalls(commands.getAppSettings);
const queryTest = setupQueryTest();
const { state } = queryTest;

const SETTINGS: AppSettingsDto = {
  actionOnInstanceLaunch: 'nothing',
  isActualTransparent: true,
  transparent: false,
  windowEffect: 'off',
};

const Listener = () => {
  useTransparencyUpdateListener();

  return null;
};

// As in the app: the listener sits above every boundary but the root one.
const mount = () =>
  queryTest.mount(() => <Listener />, newQueryClient({ staleTime: 60_000 }));

const settingsState = (client: ReturnType<typeof mount>['client']) =>
  client.getQueryState(appSettingsQueries.get().queryKey);

const expectNothingWritten = () => {
  expect(mocks.setIsActualTransparent).not.toHaveBeenCalled();
  expect(mocks.setTransparencyEnabled).not.toHaveBeenCalled();
};

const expectNothingLeaked = () => {
  expect(state.diagnostics).toEqual([]);
  expect(state.outerFallbackShown).toBe(false);
  expect(state.outerErrorShown).toBe(false);
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('useTransparencyUpdateListener', () => {
  it('should_keep_the_stored_transparency_until_the_settings_answer', async () => {
    mount();

    await vi.waitFor(() => expect(calls.count).toBe(1));
    flush();

    expectNothingWritten();
    expectNothingLeaked();

    await calls.answer(0, SETTINGS);

    await waitUntil(() =>
      expect(mocks.setIsActualTransparent).toHaveBeenCalledWith(true),
    );
    expect(mocks.setTransparencyEnabled).toHaveBeenCalledWith(false);
    expectNothingLeaked();
  });

  it('should_keep_the_stored_transparency_when_the_settings_fail_to_load', async () => {
    const { client } = mount();

    await calls.fail(0);
    await vi.waitFor(() => expect(settingsState(client)?.status).toBe('error'));
    flush();

    expectNothingWritten();
    expectNothingLeaked();

    // The next fetch brings them.
    void appSettingsCache.invalidate.get(client);
    await calls.answer(1, SETTINGS);

    await waitUntil(() =>
      expect(mocks.setTransparencyEnabled).toHaveBeenCalledWith(false),
    );
    expectNothingLeaked();
  });

  it('should_follow_a_refetch_and_keep_the_values_when_it_fails', async () => {
    const { client } = mount();

    await calls.answer(0, SETTINGS);
    await waitUntil(() =>
      expect(mocks.setTransparencyEnabled).toHaveBeenCalledWith(false),
    );

    void appSettingsCache.invalidate.get(client);
    await calls.answer(1, { ...SETTINGS, transparent: true });

    await waitUntil(() =>
      expect(mocks.setTransparencyEnabled).toHaveBeenLastCalledWith(true),
    );

    vi.clearAllMocks();
    void appSettingsCache.invalidate.get(client);
    await calls.fail(2);
    await vi.waitFor(() =>
      expect(settingsState(client)?.fetchFailureCount).toBe(1),
    );
    flush();

    // The status change may write again, but only the values already there.
    for (const call of [
      ...mocks.setIsActualTransparent.mock.calls,
      ...mocks.setTransparencyEnabled.mock.calls,
    ]) {
      expect(call).toEqual([true]);
    }

    expectNothingLeaked();
  });
});
