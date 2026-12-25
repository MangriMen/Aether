import { describe, expect, it, vi } from 'vitest';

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
    const { container } = queryTest.mount(() => <SyncPluginsButton />);
    const button = container.querySelector('button')!;

    button.click();
    await waitUntil(() => expect(button.disabled).toBe(true));
    button.click();
    expect(commands.sync).toHaveBeenCalledOnce();

    await calls.answer(0, undefined);
    await waitUntil(() => expect(button.disabled).toBe(false));
  });
});
