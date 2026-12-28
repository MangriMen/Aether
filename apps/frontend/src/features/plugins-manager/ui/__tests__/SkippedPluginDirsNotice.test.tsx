import { flush } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import { LOCALE_RESOURCES } from '@/shared/i18n';
import { deferredCalls, setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({
  listSkippedDirs: vi.fn(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  pluginsCommands: commands,
}));

import type { SkippedPluginDir } from '@/features/plugins';

import { SkippedPluginDirsNotice } from '../SkippedPluginDirsNotice';

const calls = deferredCalls<SkippedPluginDir[]>(commands.listSkippedDirs);

const queryTest = setupQueryTest();

describe('SkippedPluginDirsNotice', () => {
  it('should_show_the_warning_once_the_answer_lists_a_skipped_folder', async () => {
    const { container } = queryTest.mount(() => <SkippedPluginDirsNotice />);

    expect(container.querySelector('[role="alert"]')).toBeNull();

    await calls.answer(0, [
      { dirName: 'Bad Name', reason: { code: 'INVALID_NAME' } },
      {
        dirName: 'broken',
        reason: {
          code: 'LOAD_FAILED',
          payload: {
            error: {
              type: 'auth',
              payload: { code: 'ACCOUNT_ALREADY_EXISTS' },
            },
          },
        },
      },
    ]);
    await waitUntil(() =>
      expect(container.querySelector('[role="alert"]')).not.toBeNull(),
    );

    expect(
      [...container.querySelectorAll('li')].map((item) => item.textContent),
    ).toEqual([
      'Bad Name: the name may only contain lowercase letters, digits, "-" and "_"; rename the folder and sync the plugins',
      `broken: the plugin cannot be read: ${LOCALE_RESOURCES.en.errors.auth.ACCOUNT_ALREADY_EXISTS}`,
    ]);
    queryTest.expectNothingLeaked();
  });

  it('should_show_no_warning_when_no_folder_was_skipped', async () => {
    const { client, container } = queryTest.mount(() => (
      <SkippedPluginDirsNotice />
    ));

    await calls.answer(0, []);
    await vi.waitFor(() => expect(client.isFetching()).toBe(0));
    flush();

    expect(container.querySelector('[role="alert"]')).toBeNull();
    queryTest.expectNothingLeaked();
  });
});
