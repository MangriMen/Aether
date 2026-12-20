import { createRoot, flush } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const install = vi.hoisted(() => ({ mutate: vi.fn() }));

vi.mock('../../api/updateQueries', () => ({
  useInstallUpdate: () => install,
}));

import { useUpdate } from '../useUpdate';

const update = { version: '2.0.0', date: null, body: null };

const updateAndRestart = async (
  status: typeof update | null,
  allowRunningGames?: boolean,
) => {
  const root = createRoot((dispose) => ({ dispose, ...useUpdate() }));

  // The store is written outside the root, as a click handler would
  const installed = await root.updateAndRestart(status, allowRunningGames);
  flush();
  const updating = root.isUpdating();
  root.dispose();
  return { installed, updating };
};

beforeEach(() => {
  install.mutate.mockReset();
});

describe('useUpdate', () => {
  it('should_say_the_update_was_installed_when_the_install_succeeds', async () => {
    install.mutate.mockResolvedValue(undefined);

    expect(await updateAndRestart(update)).toEqual({
      installed: true,
      updating: false,
    });
  });

  it('should_ask_to_leave_the_running_games_only_when_told_to', async () => {
    install.mutate.mockResolvedValue(undefined);

    await updateAndRestart(update);
    await updateAndRestart(update, true);

    expect(install.mutate.mock.calls).toEqual([[false], [true]]);
  });

  it('should_say_the_update_was_not_installed_when_the_install_fails', async () => {
    install.mutate.mockRejectedValue(new Error('offline'));

    expect(await updateAndRestart(update)).toEqual({
      installed: false,
      updating: false,
    });
  });

  it('should_install_nothing_when_no_update_is_available', async () => {
    expect((await updateAndRestart(null)).installed).toBe(false);
    expect(install.mutate).not.toHaveBeenCalled();
  });
});
