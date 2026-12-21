import { describe, expect, it, vi } from 'vitest';

import { deferredCalls, setupQueryTest } from '../../../../test/queryTest';
import { waitUntil } from '../../../../test/waitUntil';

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
    ]);
    await waitUntil(() =>
      expect(container.querySelector('[role="alert"]')?.textContent).toContain(
        'Bad Name',
      ),
    );

    queryTest.expectNothingLeaked();
  });
});
