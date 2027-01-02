import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type {
  Plugin,
  PluginSettings,
  PluginSettingsView,
} from '@/features/plugins';

import { deferred } from '@/test/deferred';
import { button as findButton, group } from '@/test/dom';
import {
  deferredCalls,
  newQueryClient,
  setupQueryTest,
} from '@/test/queryTest';
import { waitForText, waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({
  getSettings: vi.fn(),
  editSettings: vi.fn(),
  isWideAllowedHost: vi.fn(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  pluginsCommands: commands,
  instanceCommands: { listImporters: () => Promise.resolve([]) },
}));

vi.mock('@/features/errors', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  showError: vi.fn(),
}));

import { showError } from '@/features/errors';
import { pluginsCache } from '@/features/plugins';
import {
  dismissDialogsWithoutUrl,
  GlobalDialogRenderer,
} from '@/shared/dialogs';

import { PluginSettingsTab } from '../PluginSettingsTab';

const edits = deferredCalls<void>(commands.editSettings);
const queryTest = setupQueryTest();

const plugin: Plugin = {
  manifest: {
    metadata: {
      id: 'a',
      name: 'A',
      version: '1.0.0',
      description: null,
      authors: [],
      license: null,
    },
    runtime: { allowedHosts: [], allowedPaths: [] },
    load: { type: 'extism', file: 'plugin.wasm' },
    api: { version: '^0.5.0', hostFunctions: [] },
  },
  capabilities: null,
  state: 'loaded',
  stateReason: null,
  restartNeeded: false,
  origin: { type: 'local' },
  hostFunctionRisks: [],
};

const folder = (hostPath: string) => ({
  hostPath,
  pluginPath: '/mnt/packs',
  readOnly: true,
});

const nothing = (): PluginSettings => ({
  allowedHosts: [],
  localHosts: [],
  allowedPaths: [],
  ignoredPaths: [],
  commandApprovals: [],
});

const view = (
  settings: PluginSettings,
  unagreed: Partial<PluginSettings> = {},
): PluginSettingsView => ({
  settings,
  unagreed: { ...nothing(), ...unagreed },
  agreedManifestHosts: [],
  behindLinks: [],
});

let saved: PluginSettings;

beforeEach(() => {
  saved = {
    allowedHosts: ['good.com'],
    localHosts: [],
    allowedPaths: [folder('C:/a')],
    ignoredPaths: [],
    commandApprovals: [],
  };
  commands.getSettings.mockImplementation(() => Promise.resolve(view(saved)));
  commands.isWideAllowedHost.mockResolvedValue(false);
});

// The dialogs outlive the screen that asked.
afterEach(() => dismissDialogsWithoutUrl());

const mountScreen = async (client = newQueryClient()) => {
  const { container } = queryTest.mount(
    () => (
      <>
        <PluginSettingsTab plugin={plugin} />
        <GlobalDialogRenderer />
      </>
    ),
    client,
  );
  await waitForText(container, 'good.com');

  return container;
};

const mount = () => mountScreen();

const SECTIONS = { hosts: 'Allowed hosts', folders: 'Allowed paths' };

/** The part of the form that lists one kind of access, with its way to add to it. */
const list = (container: HTMLElement, kind: keyof typeof SECTIONS) =>
  group(container, SECTIONS[kind])!;

const PATH_PLACEHOLDERS = {
  host: 'Folder on this computer',
  plugin: 'Path inside the plugin',
} as const;

const pathInput = (root: Element, side: 'host' | 'plugin') =>
  root.querySelector<HTMLInputElement>(
    `input[placeholder="${PATH_PLACEHOLDERS[side]}"]`,
  )!;

const rows = (container: HTMLElement, kind: keyof typeof SECTIONS) =>
  [...list(container, kind).querySelectorAll('li')].map(
    (row) => row.querySelector('input')?.value ?? row.textContent,
  );

const click = (element: Element) => {
  (element as HTMLElement).click();
  flush();
};

const button = (root: Element, name: string) => findButton(root, name)!;

/** The button of the granted item whose row shows `text`. */
const revokeButton = (container: HTMLElement, text: string) =>
  [...container.querySelectorAll('li')]
    .find((row) => row.textContent?.includes(text))!
    .querySelector('button')!;

const type = (input: HTMLInputElement, value: string) => {
  input.value = value;
  input.dispatchEvent(new InputEvent('input', { bubbles: true }));
  flush();
};

const addHost = (container: HTMLElement, host: string) => {
  const hosts = list(container, 'hosts');
  click(button(hosts, 'Add item'));
  type(hosts.querySelector('input')!, host);
  click(button(hosts, 'OK'));
};

const question = () => document.querySelector('[role="dialog"]');

const waitForQuestion = () =>
  waitUntil(() => {
    expect(question()?.textContent).toContain('almost any site');
    expect(question()!.contains(document.activeElement)).toBe(true);
  });

const sentHosts = (call: number) =>
  commands.editSettings.mock.calls[call]![1].allowedHosts;

const locked = (container: HTMLElement) =>
  container.querySelector('fieldset')!.disabled;

describe('PluginSettingsTab', () => {
  it('should_take_back_a_refused_host_and_not_send_it_again', async () => {
    const container = await mount();

    addHost(container, 'https://bad/');
    await edits.fail(0);
    await waitUntil(() => expect(rows(container, 'hosts')).toHaveLength(1));

    addHost(container, 'next.com');
    await vi.waitFor(() => expect(edits.count).toBe(2));

    expect(sentHosts(1)).toEqual(['good.com', 'next.com']);
  });

  it('should_revoke_exactly_the_local_host_pressed', async () => {
    saved.localHosts = ['localhost:443', '192.168.1.10:8080'];
    const container = await mount();

    click(revokeButton(container, '192.168.1.10:8080'));
    await vi.waitFor(() => expect(edits.count).toBe(1));

    expect(commands.editSettings).toHaveBeenCalledExactlyOnceWith('a', {
      revokeLocalHosts: ['192.168.1.10:8080'],
    });
  });

  it('should_revoke_exactly_the_command_approval_pressed', async () => {
    // One program in two folders: only the command tells the two apart.
    const approval = (currentDir: string, commandSha256: string) => ({
      jar: '/cache/tool.jar',
      currentDir,
      commandSha256,
      jarSha256: 'a'.repeat(64),
      jvmOptions: ['-Xmx2G'],
      approvedAt: '2026-11-16T10:00:00Z',
    });
    saved.commandApprovals = [
      approval('C:/first', 'b'.repeat(64)),
      approval('C:/second', 'c'.repeat(64)),
    ];
    const container = await mount();

    click(revokeButton(container, 'C:/second'));
    await vi.waitFor(() => expect(edits.count).toBe(1));

    expect(commands.editSettings).toHaveBeenCalledExactlyOnceWith('a', {
      revokeCommandApprovals: ['c'.repeat(64)],
    });
  });

  it('should_move_the_focus_to_the_next_run_or_the_tab_when_one_is_revoked', async () => {
    const approval = (currentDir: string, commandSha256: string) => ({
      jar: '/cache/tool.jar',
      currentDir,
      commandSha256,
      jarSha256: 'a'.repeat(64),
      jvmOptions: [],
      approvedAt: '2026-11-16T10:00:00Z',
    });
    saved.commandApprovals = [
      approval('C:/first', 'b'.repeat(64)),
      approval('C:/second', 'c'.repeat(64)),
    ];
    const container = await mount();

    const revoke = async (call: number, dir: string) => {
      const pressed = revokeButton(container, dir);
      pressed.focus();
      click(pressed);
      await vi.waitFor(() => expect(edits.count).toBe(call + 1));

      // A new object: the query would not see a change made inside the one it holds.
      saved = {
        ...saved,
        commandApprovals: saved.commandApprovals.filter(
          (run) => run.currentDir !== dir,
        ),
      };
      await edits.answer(call, undefined);
    };

    await revoke(0, 'C:/first');
    await waitUntil(() =>
      expect(document.activeElement).toBe(revokeButton(container, 'C:/second')),
    );

    await revoke(1, 'C:/second');
    await waitUntil(() =>
      expect(document.activeElement).toBe(container.firstElementChild),
    );
  });

  it('should_put_back_a_removed_folder_when_the_removal_is_refused', async () => {
    const container = await mount();

    click(button(list(container, 'folders'), 'Remove'));
    await waitUntil(() => expect(rows(container, 'folders')).toHaveLength(0));

    await edits.fail(0);
    await waitForText(container, 'C:/a');
  });

  it('should_show_the_saved_entry_when_the_core_writes_it_down_unchanged', async () => {
    const container = await mount();

    click(button(list(container, 'hosts'), 'Edit'));
    type(list(container, 'hosts').querySelector('input')!, 'Good.com');
    click(button(list(container, 'hosts'), 'OK'));
    await waitForText(container, 'Good.com');

    await edits.answer(0, undefined);

    await waitUntil(() => expect(container.textContent).toContain('good.com'));
    expect(container.textContent).not.toContain('Good.com');
  });

  it('should_lock_the_lists_while_an_edit_is_saved', async () => {
    const container = await mount();
    expect(locked(container)).toBe(false);

    click(button(list(container, 'folders'), 'Remove'));
    await waitUntil(() => expect(locked(container)).toBe(true));

    await edits.fail(0);
    await waitUntil(() => expect(locked(container)).toBe(false));
  });

  it('should_stay_locked_when_the_screen_is_opened_again_during_a_save', async () => {
    const client = newQueryClient();
    const first = await mountScreen(client);
    click(button(list(first, 'folders'), 'Remove'));
    await vi.waitFor(() => expect(edits.count).toBe(1));

    const second = await mountScreen(client);
    expect(locked(second)).toBe(true);

    // The save is over only when the settings were read back, not when the command returned.
    const read = deferred<PluginSettingsView>();
    commands.getSettings.mockClear().mockReturnValue(read.promise);
    await edits.answer(0, undefined);
    await vi.waitFor(() => expect(commands.getSettings).toHaveBeenCalled());
    expect(locked(second)).toBe(true);

    read.resolve(view({ ...saved, allowedPaths: [] }));
    await waitUntil(() => expect(locked(second)).toBe(false));
    expect(rows(second, 'folders')).toHaveLength(0);
  });

  it('should_keep_the_saved_edit_on_screen_when_the_settings_cannot_be_read_back', async () => {
    const container = await mount();
    commands.getSettings.mockRejectedValue(new Error('unreadable'));

    click(button(list(container, 'folders'), 'Remove'));
    await edits.answer(0, undefined);
    await waitUntil(() => expect(locked(container)).toBe(false));

    expect(rows(container, 'folders')).toHaveLength(0);
  });

  it('should_keep_an_empty_host_out_of_the_list', async () => {
    const container = await mount();

    addHost(container, '  ');

    expect(rows(container, 'hosts')).toHaveLength(1);
    await waitForText(container, 'Enter a host name');
    expect(commands.editSettings).not.toHaveBeenCalled();

    type(list(container, 'hosts').querySelector('input')!, 'n');
    await waitUntil(() =>
      expect(container.textContent).not.toContain('Enter a host name'),
    );
  });

  it('should_ask_before_a_wide_host_is_saved', async () => {
    commands.isWideAllowedHost.mockResolvedValue(true);
    const container = await mount();

    addHost(container, ' * ');
    await waitForQuestion();

    expect(commands.isWideAllowedHost).toHaveBeenCalledWith('*');
    expect(document.activeElement).toBe(button(question()!, "Don't allow"));
    expect(commands.editSettings).not.toHaveBeenCalled();

    click(button(question()!, 'Allow'));
    await vi.waitFor(() => expect(edits.count).toBe(1));

    expect(sentHosts(0)).toEqual(['good.com', '*']);
  });

  it('should_keep_a_refused_wide_host_in_the_editor', async () => {
    commands.isWideAllowedHost.mockResolvedValue(true);
    const container = await mount();

    addHost(container, '*.com');
    await waitForQuestion();
    click(button(question()!, "Don't allow"));
    await waitUntil(() => expect(question()).toBeNull());

    const input = list(container, 'hosts').querySelector('input')!;
    expect(input.value).toBe('*.com');
    await waitUntil(() => expect(document.activeElement).toBe(input));
    expect(commands.editSettings).not.toHaveBeenCalled();
  });

  it('should_ask_when_a_saved_host_is_made_wide', async () => {
    commands.isWideAllowedHost.mockImplementation((host: string) =>
      Promise.resolve(host === '*.com'),
    );
    const container = await mount();

    click(button(list(container, 'hosts'), 'Edit'));
    type(list(container, 'hosts').querySelector('input')!, '*.com');
    click(button(list(container, 'hosts'), 'OK'));
    await waitForQuestion();

    expect(commands.editSettings).not.toHaveBeenCalled();
  });

  it('should_save_an_ordinary_host_without_asking', async () => {
    const container = await mount();

    addHost(container, 'example.com');
    await vi.waitFor(() => expect(edits.count).toBe(1));

    expect(question()).toBeNull();
    expect(sentHosts(0)).toEqual(['good.com', 'example.com']);
  });

  it('should_not_save_a_host_the_core_could_not_check', async () => {
    const container = await mount();
    commands.isWideAllowedHost.mockRejectedValue(new Error('no answer'));

    addHost(container, '*');
    await vi.waitFor(() => expect(showError).toHaveBeenCalled());

    expect(commands.editSettings).not.toHaveBeenCalled();
    expect(list(container, 'hosts').querySelector('input')!.value).toBe('*');
  });

  it('should_keep_a_folder_with_an_empty_path_in_the_editor', async () => {
    const container = await mount();
    const folders = list(container, 'folders');

    click(button(folders, 'Add item'));
    type(pathInput(folders, 'host'), 'D:/typed');
    click(button(folders, 'OK'));

    await waitForText(container, 'Enter a path');
    expect(pathInput(folders, 'host').value).toBe('D:/typed');
    expect(commands.editSettings).not.toHaveBeenCalled();

    type(pathInput(folders, 'plugin'), '/mnt/typed');
    await waitUntil(() =>
      expect(container.textContent).not.toContain('Enter a path'),
    );
  });

  it('should_send_a_folder_edit_when_a_saved_host_is_empty', async () => {
    saved.allowedHosts = ['good.com', ''];
    const container = await mount();

    click(button(list(container, 'folders'), 'Remove'));
    await vi.waitFor(() => expect(edits.count).toBe(1));

    expect(commands.editSettings.mock.calls[0]![1].allowedPaths).toEqual([]);
  });

  it('should_leave_the_folder_being_typed_when_a_host_is_refused', async () => {
    const container = await mount();

    const folders = list(container, 'folders');
    click(button(folders, 'Add item'));
    type(pathInput(folders, 'host'), 'D:/typed');
    addHost(container, 'https://bad/');

    await edits.fail(0);
    await waitUntil(() => expect(rows(container, 'hosts')).toHaveLength(1));

    expect(pathInput(folders, 'host').value).toBe('D:/typed');
  });

  it('should_mark_the_access_the_user_has_not_agreed_to', async () => {
    commands.getSettings.mockResolvedValue(
      view(saved, {
        allowedHosts: ['by-hand.com'],
        allowedPaths: [{ ...folder('C:/a'), readOnly: false }],
      }),
    );
    const container = await mount();
    const texts = (kind: keyof typeof SECTIONS) =>
      [...list(container, kind).querySelectorAll('li')].map(
        (row) => row.textContent,
      );

    const [agreed, byHand] = texts('hosts');
    expect(agreed).not.toContain('Not allowed yet');
    expect(byHand).toContain('by-hand.com');
    expect(byHand).toContain('Not allowed yet');
    expect(texts('folders')).toEqual([
      expect.stringContaining('Writing not allowed yet'),
    ]);
    expect(container.textContent).toContain('the next time you enable');

    // What the plugin gets none of is not sent back: a save would agree to it.
    addHost(container, 'next.com');
    await vi.waitFor(() => expect(edits.count).toBe(1));
    expect(sentHosts(0)).toEqual(['good.com', 'next.com']);
  });

  it('should_mark_and_keep_a_folder_when_it_is_not_given_over_a_link', async () => {
    saved.allowedPaths = [folder('C:/a'), folder('C:/linked')];
    commands.getSettings.mockResolvedValue({
      ...view(saved),
      behindLinks: [folder('C:/linked')],
    });
    const container = await mount();

    const [plain, linked] = [
      ...list(container, 'folders').querySelectorAll('li'),
    ].map((row) => row.textContent);
    expect(plain).not.toContain('Not given');
    expect(linked).toContain('Not given: the path goes through a link');
    expect(container.textContent).not.toContain('the next time you enable');

    // An edit of another folder sends it back.
    click(button(list(container, 'folders'), 'Remove'));
    await vi.waitFor(() => expect(edits.count).toBe(1));
    expect(commands.editSettings.mock.calls[0]![1].allowedPaths).toEqual([
      expect.objectContaining(folder('C:/linked')),
    ]);
  });

  it('should_drop_the_mark_once_the_settings_are_read_with_the_access_agreed', async () => {
    commands.getSettings.mockResolvedValue(
      view(saved, { allowedHosts: ['good.com'] }),
    );
    const client = newQueryClient();
    const container = await mountScreen(client);
    expect(container.textContent).toContain('Not allowed yet');

    commands.getSettings.mockResolvedValue(view(saved));
    await pluginsCache.invalidate.settings(client, 'a');

    await waitUntil(() =>
      expect(container.textContent).not.toContain('Not allowed yet'),
    );
  });

  it('should_close_the_row_editor_when_another_row_is_removed', async () => {
    saved.allowedPaths = [folder('C:/a'), folder('C:/b'), folder('C:/c')];
    const container = await mount();
    const row = (index: number) =>
      list(container, 'folders').querySelectorAll('li')[index]!;

    click(button(row(1), 'Edit'));
    expect(row(1).querySelector('input')).not.toBeNull();
    click(button(row(0), 'Remove'));

    await waitUntil(() => expect(rows(container, 'folders')).toHaveLength(2));
    expect(list(container, 'folders').querySelector('input')).toBeNull();
  });
});
