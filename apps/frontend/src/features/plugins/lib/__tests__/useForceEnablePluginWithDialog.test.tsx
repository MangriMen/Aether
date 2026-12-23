import { createSignal, Show } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Errors from '@/features/errors';
import type * as Dialogs from '@/shared/dialogs';

import { deferredCalls, setupQueryTest } from '@/test/queryTest';
import { settle } from '@/test/settle';
import { waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({ enable: vi.fn() }));
const showError = vi.hoisted(() => vi.fn());
const showDialog = vi.hoisted(() => vi.fn());

vi.mock('@/platform/ipc', () => ({
  pluginsCommands: commands,
  importersCommands: {},
}));

vi.mock('@/features/errors', async (importOriginal) => ({
  ...(await importOriginal<typeof Errors>()),
  showError,
}));

vi.mock('@/shared/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof Dialogs>()),
  showDialog,
}));

import { useForceEnablePluginWithDialog } from '../useForceEnablePluginWithDialog';

const INCOMPATIBLE = {
  type: 'plugin',
  payload: { code: 'INCOMPATIBLE_API_VERSION' },
};

const plugin = {
  state: 'NotLoaded',
  manifest: { metadata: { id: 'packwiz', name: 'Packwiz' } },
};

const enabling = deferredCalls<void>(commands.enable);
const { mount } = setupQueryTest();

/** The hook under an owner the test can dispose, as a toggle button is. */
const mountToggle = () => {
  const [isShown, setIsShown] = createSignal(true);
  let tryEnable!: ReturnType<
    typeof useForceEnablePluginWithDialog
  >['tryEnable'];

  const Toggle = () => {
    ({ tryEnable } = useForceEnablePluginWithDialog());

    return null;
  };

  mount(() => (
    <Show when={isShown()}>
      <Toggle />
    </Show>
  ));

  return {
    enable: () => tryEnable(plugin),
    leave: () => {
      setIsShown(false);
      settle();
    },
  };
};

describe('useForceEnablePluginWithDialog', () => {
  beforeEach(() => {
    showError.mockClear();
    showDialog.mockClear();
  });

  it('should_offer_to_force_enable_an_incompatible_plugin', async () => {
    const toggle = mountToggle();

    const enabled = toggle.enable();
    await enabling.fail(0, INCOMPATIBLE);
    await enabled;

    expect(showDialog).toHaveBeenCalledOnce();
    expect(showError).not.toHaveBeenCalled();
  });

  it('should_report_the_refusal_to_a_user_who_has_left', async () => {
    const toggle = mountToggle();

    const enabled = toggle.enable();
    // The user leaves in a later tick: a write made in the same one waits for the mutation.
    settle();
    toggle.leave();
    await enabling.fail(0, INCOMPATIBLE);
    await enabled;

    await waitUntil(() => expect(showError).toHaveBeenCalledOnce());
    expect(showDialog).not.toHaveBeenCalled();
  });
});
