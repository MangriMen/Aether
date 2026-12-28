import { describe, expect, it, vi } from 'vitest';

import { deferredCalls, setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({ installUpdate: vi.fn() }));

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  updateCommands: commands,
}));

const showError = vi.hoisted(() => vi.fn());

vi.mock('@/features/errors', () => ({ showError }));

import { useUpdate } from '../useUpdate';

const installs = deferredCalls<void>(commands.installUpdate);
const queryTest = setupQueryTest();

const update = { version: '2.0.0', date: null, body: null };

describe('useUpdate state', () => {
  it('should_show_the_install_to_every_user_of_the_hook_while_it_runs', async () => {
    let install!: ReturnType<typeof useUpdate>;

    const Starter = () => {
      install = useUpdate();

      return null;
    };

    const Watcher = () => {
      const { isUpdating } = useUpdate();

      return <>{String(isUpdating())}</>;
    };

    const { container } = queryTest.mount(() => (
      <>
        <Starter />
        <Watcher />
      </>
    ));

    void install.updateAndRestart(update);
    await waitUntil(() => expect(container.textContent).toBe('true'));

    await installs.answer(0, undefined);
    await waitUntil(() => expect(container.textContent).toBe('false'));
    queryTest.expectNothingLeaked();
  });

  it('should_show_the_translated_error_when_the_install_fails', async () => {
    let install!: ReturnType<typeof useUpdate>;
    queryTest.mount(() => {
      install = useUpdate();

      return null;
    });
    const err = { type: 'update', payload: { code: 'NETWORK' } };

    const installed = install.updateAndRestart(update);
    await installs.fail(0, err);

    await expect(installed).resolves.toBe(false);
    expect(showError).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ title: 'Failed to install update', err }),
    );
  });
});
