import { describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import { button } from '@/test/dom';
import { deferredCalls, setupQueryTest } from '@/test/queryTest';
import { letMutationsRun, waitUntil } from '@/test/waitUntil';

import type { Plugin } from '../../model/plugin';

const commands = vi.hoisted(() => ({ enable: vi.fn() }));

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<typeof Ipc>()),
  pluginsCommands: commands,
}));

import { TogglePluginButton } from '../TogglePluginButton';

const enabling = deferredCalls<void>(commands.enable);
const { mount } = setupQueryTest();

const PLUGIN = {
  state: 'not_loaded',
  manifest: { metadata: { id: 'p', name: 'P' } },
} as unknown as Plugin;

describe('TogglePluginButton', () => {
  // A disabled button drops the focus in the app, and the question that the enabling may ask
  // would then have nowhere to give it back. jsdom keeps the focus, so the cause is checked.
  it('should_stay_focusable_and_ignore_presses_while_the_plugin_is_busy', async () => {
    const { container } = mount(() => <TogglePluginButton plugin={PLUGIN} />);
    const toggle = button(container, 'Enable')!;

    toggle.click();
    await waitUntil(() =>
      expect(toggle.getAttribute('aria-disabled')).toBe('true'),
    );
    toggle.click();
    await letMutationsRun();

    expect(toggle.disabled).toBe(false);
    expect(enabling.count).toBe(1);
  });
});
