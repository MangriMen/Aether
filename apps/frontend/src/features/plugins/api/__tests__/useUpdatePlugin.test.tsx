import { flush } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import type { PluginUpdateInfoDto } from '@/platform/bindings/plugin';

import {
  deferredCalls,
  newQueryClient,
  setupQueryTest,
} from '@/test/queryTest';

const commands = vi.hoisted(() => ({
  updatePlugin: vi.fn(() => Promise.resolve()),
  checkForUpdates: vi.fn(),
  get: vi.fn(() => Promise.reject(new Error('not under test'))),
}));

const showError = vi.hoisted(() => vi.fn());

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  pluginsCommands: commands,
}));

vi.mock('@/features/errors', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  showError,
}));

import { pluginKeys } from '../pluginQueryKeys';
import {
  useIsRecheckingUpdates,
  useUpdatePlugin,
  useUpdatesData,
} from '../pluginUpdateQueries';

const checks = deferredCalls<PluginUpdateInfoDto>(commands.checkForUpdates);
const queryTest = setupQueryTest();

const found = {
  currentVersion: '1.0.0',
  currentTag: 'v1.0.0',
  latestVersion: '2.0.0',
  latestTag: 'v2.0.0',
  hasUpdate: true,
  allReleases: [],
} satisfies PluginUpdateInfoDto;

/** A plugin whose check found an update, and the update of it. */
const mount = () => {
  const client = newQueryClient();
  client.setQueryData(pluginKeys.updates('packwiz'), found);

  let updates!: ReturnType<typeof useUpdatesData>;
  let updatePlugin!: ReturnType<typeof useUpdatePlugin>;
  let isRechecking!: ReturnType<typeof useIsRecheckingUpdates>;

  const Probe = () => {
    updates = useUpdatesData(() => 'packwiz');
    isRechecking = useIsRecheckingUpdates(() => 'packwiz');
    updatePlugin = useUpdatePlugin();

    return null;
  };

  queryTest.mount(() => <Probe />, client);

  return {
    updates: () => updates(),
    isRechecking: () => isRechecking(),
    update: () =>
      updatePlugin.mutate({
        id: 'packwiz',
        update: {
          sourceType: 'github',
          identifier: 'owner/repo',
          repositoryId: '1',
          tag: 'v2.0.0',
          archiveSha256: 'hash',
          token: 'token',
        },
      }),
  };
};

describe('useUpdatePlugin', () => {
  it('should_succeed_and_forget_the_old_check_when_the_next_check_fails', async () => {
    const { updates, update } = mount();

    const done = update();
    await checks.fail(0);
    await done;
    flush();

    expect(updates()).toBeUndefined();
    expect(showError).not.toHaveBeenCalled();
    queryTest.expectNothingLeaked();
  });

  it('should_report_the_failure_unless_what_was_shown_no_longer_holds', async () => {
    const { update } = mount();

    commands.updatePlugin.mockRejectedValueOnce({
      type: 'plugin',
      payload: {
        code: 'REPLACED_PLUGIN_CHANGED',
        payload: { pluginId: 'packwiz' },
      },
    });
    await expect(update()).rejects.toBeDefined();
    expect(showError).not.toHaveBeenCalled();

    commands.updatePlugin.mockRejectedValueOnce(new Error('network'));
    await expect(update()).rejects.toBeDefined();
    expect(showError).toHaveBeenCalledTimes(1);
  });

  it('should_show_what_the_check_after_an_update_finds', async () => {
    const { updates, isRechecking, update } = mount();

    const done = update();
    await done;
    flush();

    expect(isRechecking()).toBe(true);

    await checks.answer(0, {
      ...found,
      currentTag: 'v2.0.0',
      hasUpdate: false,
    });

    await vi.waitFor(() => {
      flush();
      expect(updates()?.currentTag).toBe('v2.0.0');
    });
  });
});
