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

import { useUpdatePlugin, useUpdatesData } from '../pluginQueries';
import { pluginKeys } from '../pluginQueryKeys';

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

  const Probe = () => {
    updates = useUpdatesData(() => 'packwiz');
    updatePlugin = useUpdatePlugin();

    return null;
  };

  queryTest.mount(() => <Probe />, client);

  return {
    updates: () => updates(),
    update: () =>
      updatePlugin.mutate({
        id: 'packwiz',
        tag: 'v2.0.0',
        archiveSha256: 'hash',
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

  it('should_show_what_the_check_after_an_update_finds', async () => {
    const { updates, update } = mount();

    const done = update();
    await checks.answer(0, {
      ...found,
      currentTag: 'v2.0.0',
      hasUpdate: false,
    });
    await done;

    await vi.waitFor(() => {
      flush();
      expect(updates()?.currentTag).toBe('v2.0.0');
    });
  });
});
