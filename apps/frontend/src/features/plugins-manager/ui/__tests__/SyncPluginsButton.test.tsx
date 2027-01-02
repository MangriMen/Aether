import { describe, expect, it, vi } from 'vitest';

import { isBlocked } from '@/test/dom';
import { deferredCalls, setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({ sync: vi.fn() }));

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  pluginsCommands: commands,
}));

import { SyncPluginsButton } from '../SyncPluginsButton';

const calls = deferredCalls<void>(commands.sync);
const queryTest = setupQueryTest();

describe('SyncPluginsButton', () => {
  it('should_not_start_another_sync_while_one_is_under_way', async () => {
    // The second one stands for a pane that was closed and opened again.
    const { container } = queryTest.mount(() => (
      <>
        <SyncPluginsButton />
        <SyncPluginsButton />
      </>
    ));
    const [first, second] = container.querySelectorAll('button');

    first!.click();
    await waitUntil(() => expect(isBlocked(second)).toBe(true));
    second!.click();
    expect(commands.sync).toHaveBeenCalledOnce();

    await calls.answer(0, undefined);
    await waitUntil(() => expect(isBlocked(second)).toBe(false));
  });
});
