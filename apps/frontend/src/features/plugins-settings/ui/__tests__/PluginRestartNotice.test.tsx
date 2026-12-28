import { createSignal, flush } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Plugin } from '@/features/plugins';
import type * as Ipc from '@/platform/ipc';

import { button } from '@/test/dom';
import { alert, setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

const reload = vi.hoisted(() => vi.fn());

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<typeof Ipc>()),
  pluginsCommands: { reload },
}));

import { PluginRestartNotice } from '../PluginRestartNotice';

const { mount } = setupQueryTest();

const pluginWith = (restartNeeded: boolean) =>
  ({ manifest: { metadata: { id: 'p' } }, restartNeeded }) as unknown as Plugin;

const BUSY = { type: 'plugin', payload: { code: 'BUSY' } };

beforeEach(() => {
  reload.mockReset().mockResolvedValue(null);
});

const render = () => {
  const [needed, setNeeded] = createSignal(true);
  const { container } = mount(() => (
    <PluginRestartNotice plugin={pluginWith(needed())} />
  ));
  const notice = () => container.querySelector('[role="status"]');

  return {
    container,
    notice,
    setNeeded: (value: boolean) => {
      setNeeded(value);
      flush();
    },
  };
};

describe('PluginRestartNotice', () => {
  it('shows only while a restart is needed', () => {
    const view = render();

    expect(view.notice()?.textContent).toContain(
      'Folders will apply after the plugin restarts',
    );

    view.setNeeded(false);

    expect(view.notice()).toBeNull();
  });

  it('restarts the plugin from the notice', async () => {
    const view = render();

    button(view.container, 'Restart')!.click();

    await waitUntil(() => expect(reload).toHaveBeenCalled());
    expect(reload.mock.calls[0]![0]).toBe('p');
    expect(alert(view.container)).toBeNull();
  });

  it('shows why a restart was refused, and forgets it for a later need', async () => {
    reload.mockRejectedValue(BUSY);
    const view = render();

    button(view.container, 'Restart')!.click();
    await waitUntil(() =>
      expect(alert(view.container)?.textContent).toContain('Plugin is busy'),
    );

    view.setNeeded(false);
    view.setNeeded(true);

    expect(view.notice()).not.toBeNull();
    expect(alert(view.container)).toBeNull();
  });
});
