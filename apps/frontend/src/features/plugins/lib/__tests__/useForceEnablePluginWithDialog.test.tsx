import { createSignal, Show } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Errors from '@/features/errors';
import type * as Dialogs from '@/shared/dialogs';

import { deferredCalls, setupQueryTest } from '@/test/queryTest';
import { settle } from '@/test/settle';
import { waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({ enable: vi.fn(), forceEnable: vi.fn() }));
const showError = vi.hoisted(() => vi.fn());
const showDialog = vi.hoisted(() => vi.fn());
const closeDialog = vi.hoisted(() => vi.fn());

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
  closeDialog,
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
    closeDialog.mockClear();
    commands.forceEnable.mockReset().mockResolvedValue(null);
  });

  it('should_offer_to_force_enable_an_incompatible_plugin', async () => {
    const toggle = mountToggle();

    const enabled = toggle.enable();
    await enabling.fail(0, INCOMPATIBLE);
    await enabled;

    expect(showDialog).toHaveBeenCalledOnce();
    expect(showError).not.toHaveBeenCalled();
  });

  it('should_force_enable_the_plugin_and_close_the_dialog_when_confirmed', async () => {
    const toggle = mountToggle();

    const enabled = toggle.enable();
    await enabling.fail(0, INCOMPATIBLE);
    await enabled;
    const [dialogId, , props] = showDialog.mock.calls[0]!;

    expect(commands.forceEnable).not.toHaveBeenCalled();
    props.onConfirm();

    await vi.waitFor(() =>
      expect(commands.forceEnable.mock.calls[0]?.[0]).toBe('packwiz'),
    );
    expect(closeDialog).toHaveBeenCalledExactlyOnceWith(dialogId);
  });

  it('should_show_any_other_refusal_without_offering_to_force', async () => {
    const toggle = mountToggle();
    const err = { type: 'plugin', payload: { code: 'HASH_MISMATCH' } };

    const enabled = toggle.enable();
    await enabling.fail(0, err);
    await enabled;

    await waitUntil(() =>
      expect(showError).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ err }),
      ),
    );
    expect(showDialog).not.toHaveBeenCalled();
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
