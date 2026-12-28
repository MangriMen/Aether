import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { deferredCalls, setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

import type {
  Plugin,
  PluginUpdateDiff,
  PluginUpdatePreview,
} from '../../model/plugin';

import { pluginKeys } from '../../api/pluginQueryKeys';

const commands = vi.hoisted(() => ({
  previewPluginUpdate: vi.fn(),
}));

const state = vi.hoisted(() => ({
  mutate: vi.fn(),
  pending: false,
}));

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  pluginsCommands: commands,
}));

// The update itself is not under test: only the preview it is confirmed from.
vi.mock('../../api/pluginUpdateQueries', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useUpdatePlugin: () => ({
    mutate: state.mutate,
    get isPending() {
      return state.pending;
    },
  }),
  useIsUpdatingPlugin: () => () => state.pending,
}));

const { PluginUpdateDialog } = await import('../PluginUpdateDialog');

const calls = deferredCalls<PluginUpdatePreview>(commands.previewPluginUpdate);

const queryTest = setupQueryTest();

const plugin = {
  manifest: { metadata: { id: 'packwiz', name: 'Packwiz' } },
} as unknown as Plugin;

const noChanges = (): PluginUpdateDiff => ({
  addedHostFunctions: [],
  removedHostFunctions: [],
  addedRisks: [],
  addedAllowedHosts: [],
  removedAllowedHosts: [],
  addedCapabilities: [],
  removedCapabilities: [],
  changedCapabilities: [],
  addsRisk: false,
  isEmpty: true,
});

const preview = (
  diff: PluginUpdateDiff = noChanges(),
  tag = 'v2',
): PluginUpdatePreview => ({
  release: {
    tag,
    manifest: {
      id: 'packwiz',
      name: 'Packwiz',
      version: '2.0.0',
      description: null,
      authors: [],
      license: null,
      apiVersion: '^0.5.0',
      allowedHosts: ['*'],
      wideAllowedHosts: ['*'],
      hostFunctions: ['run_command'],
      hostFunctionRisks: ['runs_programs'],
    },
    capabilities: null,
    archiveSha256: 'abc123',
  },
  installedVersion: '1.0.0',
  diff,
});

const mountDialog = (
  onClose: () => void = () => {},
  tag: string | null = 'v2',
) =>
  queryTest.mount(() => (
    <PluginUpdateDialog plugin={plugin} tag={tag} onClose={onClose} />
  ));

const confirmButton = () =>
  [...document.querySelectorAll('button')].find(
    (b) => b.textContent?.trim() === 'Update',
  );

const waitForCall = (index: number) =>
  vi.waitFor(() => expect(calls.count).toBeGreaterThan(index));

/** Mounts the dialog and gives its preview, so the update can be confirmed. */
const mountReady = async (
  answer: PluginUpdatePreview = preview(),
  onClose: () => void = () => {},
) => {
  const mounted = mountDialog(onClose);

  await calls.answer(0, answer);
  await waitUntil(() => expect(confirmButton()?.disabled).toBe(false));

  return mounted;
};

describe('PluginUpdateDialog', () => {
  beforeEach(() => {
    commands.previewPluginUpdate.mockClear();
    state.mutate.mockReset();
    state.mutate.mockResolvedValue(null);
    state.pending = false;
  });

  it('should_send_the_tag_and_hash_of_the_previewed_archive_when_the_update_is_confirmed', async () => {
    const onClose = vi.fn();
    await mountReady(preview(), onClose);

    expect(commands.previewPluginUpdate).toHaveBeenCalledWith('packwiz', 'v2');
    confirmButton()?.click();

    await vi.waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(state.mutate).toHaveBeenCalledWith({
      id: 'packwiz',
      tag: 'v2',
      archiveSha256: 'abc123',
    });
  });

  it('should_update_once_when_confirmed_twice_at_once', async () => {
    const onClose = vi.fn();
    await mountReady(preview(), onClose);

    confirmButton()?.click();
    confirmButton()?.click();

    await vi.waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(state.mutate).toHaveBeenCalledTimes(1);
  });

  it('should_keep_the_update_out_of_reach_when_the_preview_has_not_answered', () => {
    mountDialog();

    expect(document.body.textContent).toContain('Loading');
    expect(confirmButton()?.disabled).toBe(true);
  });

  it('should_keep_the_update_out_of_reach_until_the_answer_when_an_older_preview_is_read_again', async () => {
    const { client } = await mountReady();

    void client.refetchQueries({
      queryKey: pluginKeys.updatePreview('packwiz'),
    });
    await waitForCall(1);
    await waitUntil(() => expect(confirmButton()?.disabled).toBe(true));

    confirmButton()?.click();
    expect(state.mutate).not.toHaveBeenCalled();

    await calls.answer(1, preview());
    await waitUntil(() => expect(confirmButton()?.disabled).toBe(false));
    queryTest.expectNothingLeaked();
  });

  it('should_keep_the_update_out_of_reach_when_the_preview_is_of_another_tag', async () => {
    const { client } = mountDialog();

    await calls.answer(0, preview(noChanges(), 'v3'));
    await waitUntil(() =>
      expect(
        client.getQueryState(pluginKeys.updatePreview('packwiz', 'v2'))?.status,
      ).toBe('success'),
    );

    expect(confirmButton()?.disabled).toBe(true);
  });

  it('should_warn_and_list_what_the_new_version_adds_when_it_adds_a_risk', async () => {
    await mountReady(
      preview({
        ...noChanges(),
        addedHostFunctions: [{ name: 'run_command', risk: 'runs_programs' }],
        addedRisks: ['runs_programs'],
        addedAllowedHosts: [{ entry: '*', wide: true }],
        removedAllowedHosts: ['api.example.com'],
        addedCapabilities: [{ kind: 'importer', id: 'mrpack', name: 'Mrpack' }],
        addsRisk: true,
        isEmpty: false,
      }),
    );

    const diff = document.querySelector('[data-testid="plugin-update-diff"]');
    const text = diff?.textContent ?? '';

    expect(text).toContain('asks for more than the installed one');
    expect(text).toContain('can ask to run a program');
    expect(text).toContain('Matches almost any site');
    expect(text).toContain('run_command');
    expect(text).toContain('api.example.com');
    expect(text).toContain('Mrpack (importer)');
    expect(document.body.textContent).toContain('1.0.0');
    expect(document.body.textContent).toContain('2.0.0');
  });

  it('should_say_nothing_changes_when_both_versions_ask_for_the_same', async () => {
    await mountReady();

    expect(document.body.textContent).toContain(
      'asks for the same as the installed one',
    );
    expect(document.body.textContent).not.toContain(
      'asks for more than the installed one',
    );
  });

  it('should_offer_no_update_when_the_preview_fails', async () => {
    mountDialog();

    await calls.fail(0, new Error('network'));
    await waitUntil(() =>
      expect(document.body.textContent).toContain(
        'Could not read the new version',
      ),
    );

    expect(confirmButton()?.disabled).toBe(true);
  });

  it('should_read_the_preview_again_and_stay_open_when_the_update_fails', async () => {
    state.mutate.mockRejectedValue(new Error('changed'));
    const onClose = vi.fn();
    await mountReady(preview(), onClose);

    confirmButton()?.click();
    await waitForCall(1);

    expect(onClose).not.toHaveBeenCalled();
  });

  it('should_keep_the_update_disabled_until_the_answer_when_reading_the_preview_again_failed', async () => {
    state.mutate.mockRejectedValue(new Error('changed'));
    const { client } = await mountReady();

    confirmButton()?.click();
    await calls.fail(1);
    await waitUntil(() =>
      expect(document.body.textContent).toContain(
        'Could not read the new version',
      ),
    );

    expect(confirmButton()?.disabled).toBe(true);

    void client.refetchQueries({
      queryKey: pluginKeys.updatePreview('packwiz'),
    });
    await waitForCall(2);
    await waitUntil(() => expect(confirmButton()?.disabled).toBe(true));

    await calls.answer(2, preview());
    await waitUntil(() => expect(confirmButton()?.disabled).toBe(false));
    expect(document.body.textContent).not.toContain(
      'Could not read the new version',
    );
  });

  it('should_stay_open_and_keep_cancel_out_of_reach_when_the_update_runs', async () => {
    state.pending = true;
    const onClose = vi.fn();
    mountDialog(onClose);
    await calls.answer(0, preview());
    await waitUntil(() =>
      expect(document.body.textContent).not.toContain('Loading'),
    );

    const cancel = [...document.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Cancel',
    );
    expect(cancel?.disabled).toBe(true);

    document.activeElement?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );

    expect(onClose).not.toHaveBeenCalled();
    expect(confirmButton()).toBeDefined();
  });

  it('should_close_on_escape_when_no_update_runs', async () => {
    const onClose = vi.fn();
    await mountReady(preview(), onClose);

    document.activeElement?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );

    expect(onClose).toHaveBeenCalled();
  });

  it('should_list_a_changed_capability_and_the_capabilities_of_the_new_version', async () => {
    const answer = preview({
      ...noChanges(),
      changedCapabilities: [
        { kind: 'content_provider', id: 'mods', name: 'Mods' },
      ],
      isEmpty: false,
    });
    answer.release.capabilities = {
      importers: [{ id: 'mrpack', name: 'Mrpack files' }],
      updaters: [],
      contentProviders: [{ id: 'mods', name: 'Mods catalogue' }],
    } as unknown as PluginUpdatePreview['release']['capabilities'];
    // The capability cards measure themselves; jsdom has no ResizeObserver.
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    onTestFinished(() => void vi.unstubAllGlobals());
    await mountReady(answer);

    expect(document.body.textContent).toContain(
      'Capabilities that work differently now',
    );
    expect(document.body.textContent).toContain('Mods (content provider)');
    expect(document.body.textContent).toMatch(/Mrpack files\s*\(mrpack\)/);
    expect(document.body.textContent).toMatch(/Mods catalogue\s*\(mods\)/);
  });

  it('should_show_nothing_and_ask_nothing_when_no_release_is_picked', () => {
    mountDialog(() => {}, null);

    expect(confirmButton()).toBeUndefined();
    expect(commands.previewPluginUpdate).not.toHaveBeenCalled();
  });
});
