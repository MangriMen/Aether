import { createRoot, createSignal } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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
}));

const [isUpdating, setIsUpdating] = createRoot(() => createSignal(false));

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
      return isUpdating();
    },
  }),
  useIsUpdatingPlugin: () => isUpdating,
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
  source: {
    sourceType: 'github',
    identifier: 'owner/repo',
    repositoryId: '1',
    status: { type: 'confirmed' },
  },
  installedVersion: '1.0.0',
  diff,
  settings: null,
  hasUnagreedAccess: false,
  token: 'token of 1.0.0',
});

const previewFrom = (
  source: Partial<PluginUpdatePreview['source']>,
): PluginUpdatePreview => {
  const shown = preview();

  return { ...shown, source: { ...shown.source, ...source } };
};

const changedSource = () =>
  previewFrom({
    identifier: 'evil/repo',
    status: { type: 'changed', installedFrom: 'owner/repo' },
  });

const accessTo = (host: string) =>
  ({ allowedHosts: [host] }) as PluginUpdatePreview['settings'];

const alerts = () => document.querySelectorAll('[role="alert"]');

const sourceText = () =>
  document.querySelector('[data-testid="plugin-update-source"]')?.textContent;

const STALE_TEXT = 'changed after they were shown';

const staleError = {
  type: 'plugin',
  payload: {
    code: 'REPLACED_PLUGIN_CHANGED',
    payload: { pluginId: 'packwiz' },
  },
};

/** Longer than the moment the button is held for after a question shows. */
const waitUntilReady = () =>
  waitUntil(() => expect(confirmButton()?.disabled).toBe(false), {
    timeout: 5000,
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
  await waitUntilReady();

  return mounted;
};

describe('PluginUpdateDialog', () => {
  // `waitFor` moves the fake time on: the button is not waited for in real time.
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    commands.previewPluginUpdate.mockClear();
    state.mutate.mockReset();
    state.mutate.mockResolvedValue(null);
    setIsUpdating(false);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should_show_the_repository_alone_when_its_source_is_confirmed', async () => {
    await mountReady();

    expect(sourceText()).toBe('Downloads from GitHubowner/repo');
  });

  it('should_say_what_the_update_confirms_when_the_source_is_not_confirmed', async () => {
    await mountReady(previewFrom({ status: { type: 'unconfirmed' } }));

    expect(sourceText()).toContain('owner/repo');
    expect(sourceText()).toContain('the launcher has not confirmed it');
    expect(sourceText()).not.toContain('keeps the access');
    expect(alerts()).toHaveLength(0);
  });

  it('should_list_the_access_the_new_version_gets_when_the_source_is_not_confirmed', async () => {
    await mountReady({
      ...previewFrom({ status: { type: 'unconfirmed' } }),
      settings: accessTo('example.com'),
    });

    expect(sourceText()).toContain('example.com');
  });

  it('should_say_that_access_will_be_asked_about_when_the_settings_hold_more_than_was_agreed_to', async () => {
    await mountReady({ ...preview(), hasUnagreedAccess: true });

    expect(document.body.textContent).toContain(
      'also hold access you have not allowed',
    );
  });

  it('should_warn_and_show_both_repositories_and_the_inherited_access_when_the_source_changed', async () => {
    await mountReady({
      ...changedSource(),
      settings: accessTo('example.com'),
    });

    expect(confirmButton()?.className).toContain('warning');
    const alert = alerts()[0]?.textContent;
    expect(alert).toContain('from a repository of another name');
    expect(alert).toContain('evil/repo');
    expect(alert).toContain('Installed before fromowner/repo');
    expect(alert).toContain('example.com');
  });

  it('should_warn_and_show_both_repositories_when_the_one_in_the_folder_leads_to_another', async () => {
    await mountReady(
      previewFrom({
        identifier: 'new/home',
        status: { type: 'redirected', from: 'owner/repo' },
      }),
    );

    expect(confirmButton()?.className).toContain('warning');
    const alert = alerts()[0]?.textContent;
    expect(alert).toContain('Downloads from GitHubnew/home');
    expect(alert).toContain("Named in the plugin's folderowner/repo");
  });

  it('should_warn_and_show_the_inherited_access_when_another_repository_has_the_name', async () => {
    await mountReady({
      ...previewFrom({ status: { type: 'other_repository' } }),
      settings: accessTo('example.com'),
    });

    expect(confirmButton()?.className).toContain('warning');
    const alert = alerts()[0]?.textContent;
    expect(alert).toContain("The repository's name is the same");
    expect(alert).toContain('example.com');
    // The same name twice would tell nothing.
    expect(alert?.split('owner/repo')).toHaveLength(2);
  });

  it('should_warn_and_show_both_names_when_the_repository_was_renamed', async () => {
    await mountReady(
      previewFrom({
        identifier: 'new/home',
        status: { type: 'renamed', installedFrom: 'owner/repo' },
      }),
    );

    expect(confirmButton()?.className).toContain('warning');
    const alert = alerts()[0]?.textContent;
    expect(alert).toContain('has another name now');
    expect(alert).toContain('Downloads from GitHubnew/home');
    expect(alert).toContain('Installed before fromowner/repo');
  });

  it('should_say_without_a_warning_that_only_the_name_is_known_when_the_repository_is_not', async () => {
    await mountReady({
      ...previewFrom({ status: { type: 'name_only' } }),
      settings: accessTo('example.com'),
    });

    expect(sourceText()).toContain('did not remember the repository itself');
    expect(sourceText()).toContain('example.com');
    expect(alerts()).toHaveLength(0);
    expect(confirmButton()?.className).not.toContain('warning');
  });

  it('should_say_that_the_cache_goes_to_the_new_source_when_no_access_was_given', async () => {
    await mountReady(changedSource());

    expect(alerts()[0]?.textContent).toContain('cache');
  });

  it('should_read_out_one_warning_when_the_source_found_after_a_refusal_has_changed', async () => {
    state.mutate.mockRejectedValueOnce(staleError);
    await mountReady();

    confirmButton()?.click();
    await calls.answer(1, changedSource());
    await waitUntil(() =>
      expect(sourceText()).toContain('from a repository of another name'),
    );

    expect(alerts()).toHaveLength(1);
    expect(alerts()[0]?.textContent).toContain(STALE_TEXT);
  });

  it('should_put_the_focus_on_cancel_when_the_question_is_asked_again', async () => {
    state.mutate.mockImplementationOnce(() => {
      setIsUpdating(true);

      return Promise.reject(staleError);
    });
    queryTest.mount(() => <button>behind</button>);
    await mountReady();

    confirmButton()?.click();
    // The settings behind take the focus as soon as both buttons here are disabled.
    const behind = [...document.querySelectorAll('button')].find(
      (button) => button.textContent === 'behind',
    );
    behind?.focus();
    expect(document.activeElement).toBe(behind);
    await waitUntil(() =>
      expect(document.body.textContent).toContain(STALE_TEXT),
    );
    // Cancel takes the focus only once the update is over: it is disabled until then.
    setIsUpdating(false);

    await waitUntil(() =>
      expect(document.activeElement?.textContent).toBe('Cancel'),
    );
  });

  it('should_not_ask_to_check_again_when_there_is_nothing_to_check', async () => {
    state.mutate.mockRejectedValueOnce(staleError);
    await mountReady();

    confirmButton()?.click();
    await calls.fail(1, new Error('network'));
    await waitUntil(() =>
      expect(document.body.textContent).toContain(
        'Could not read the new version',
      ),
    );

    expect(document.body.textContent).not.toContain(STALE_TEXT);
  });

  it('should_write_out_what_is_not_seen_when_the_repository_name_has_it', async () => {
    await mountReady(previewFrom({ identifier: 'owner/\u202Eoper' }));

    expect(sourceText()).toContain('owner/⟨U+202E⟩oper');
  });

  it('should_keep_the_update_out_of_reach_right_after_the_repository_shows', async () => {
    mountDialog();
    await calls.answer(0, preview());
    await waitUntil(() => expect(sourceText()).toBeDefined());

    expect(confirmButton()?.disabled).toBe(true);
    await waitUntilReady();
  });

  it('should_ask_again_with_what_there_is_now_when_the_source_changed_after_it_was_shown', async () => {
    state.mutate.mockRejectedValueOnce(staleError);
    await mountReady();

    confirmButton()?.click();
    await calls.answer(
      1,
      previewFrom({
        identifier: 'evil/repo',
        status: { type: 'unconfirmed' },
      }),
    );
    await waitUntil(() => expect(sourceText()).toContain('evil/repo'));
    expect(document.body.textContent).toContain(STALE_TEXT);
    expect(confirmButton()?.disabled).toBe(true);

    await waitUntilReady();
    confirmButton()?.click();
    await vi.waitFor(() => expect(state.mutate).toHaveBeenCalledTimes(2));
    expect(state.mutate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        update: expect.objectContaining({ identifier: 'evil/repo' }) as unknown,
      }),
    );
  });

  it('should_not_read_the_preview_again_when_the_plugins_are', async () => {
    const { client } = await mountReady();

    await client.invalidateQueries({ queryKey: pluginKeys.all });

    expect(calls.count).toBe(1);
  });

  it('should_send_exactly_what_was_shown_when_the_update_is_confirmed', async () => {
    const onClose = vi.fn();
    await mountReady(preview(), onClose);

    expect(commands.previewPluginUpdate).toHaveBeenCalledWith('packwiz', 'v2');
    confirmButton()?.click();

    await vi.waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(state.mutate).toHaveBeenCalledWith({
      id: 'packwiz',
      update: {
        sourceType: 'github',
        identifier: 'owner/repo',
        repositoryId: '1',
        tag: 'v2',
        archiveSha256: 'abc123',
        token: 'token of 1.0.0',
      },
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

  it('should_focus_cancel_when_the_dialog_opens', async () => {
    mountDialog();

    await vi.waitFor(() =>
      expect(document.activeElement?.textContent).toBe('Cancel'),
    );
  });

  it('should_keep_the_update_out_of_reach_when_the_preview_has_not_answered', () => {
    mountDialog();

    expect(document.body.textContent).toContain('Loading');
    expect(confirmButton()?.disabled).toBe(true);
  });

  it('should_keep_the_update_out_of_reach_until_the_answer_when_an_older_preview_is_read_again', async () => {
    const { client } = await mountReady();

    void client.refetchQueries({
      queryKey: pluginKeys.updatePreview('packwiz', 'v2'),
    });
    await waitForCall(1);
    await waitUntil(() => expect(confirmButton()?.disabled).toBe(true));

    confirmButton()?.click();
    expect(state.mutate).not.toHaveBeenCalled();

    await calls.answer(1, preview());
    await waitUntilReady();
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
      queryKey: pluginKeys.updatePreview('packwiz', 'v2'),
    });
    await waitForCall(2);
    await waitUntil(() => expect(confirmButton()?.disabled).toBe(true));

    await calls.answer(2, preview());
    await waitUntilReady();
    expect(document.body.textContent).not.toContain(
      'Could not read the new version',
    );
  });

  it('should_stay_open_and_keep_cancel_out_of_reach_when_the_update_runs', async () => {
    setIsUpdating(true);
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
    await mountReady(answer);

    expect(document.body.textContent).toContain(
      'Capabilities that work differently now',
    );
    expect(document.body.textContent).toContain('Mods (content source)');
    expect(document.body.textContent).toMatch(/Mrpack files\s*\(mrpack\)/);
    expect(document.body.textContent).toMatch(/Mods catalogue\s*\(mods\)/);
  });

  it('should_show_nothing_and_ask_nothing_when_no_release_is_picked', () => {
    mountDialog(() => {}, null);

    expect(confirmButton()).toBeUndefined();
    expect(commands.previewPluginUpdate).not.toHaveBeenCalled();
  });
});
